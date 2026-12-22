// src/lib/auth/invitation-accept.ts
// Service-role backed invitation verification and acceptance (TechSpec §4, AppFlow §5)
// Allowlisted in scripts/check-service-imports.cjs

import crypto from "crypto";
import { createServiceClient } from "@/lib/supabase/service";

export interface InvitationDetails {
  id: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  workspaceSealHue: number;
  workspaceSeatLimit: number;
  email: string;
  role: "admin" | "member" | "viewer";
  invitedByName: string;
  invitedByEmail: string;
  expiresAt: string;
  isExpired: boolean;
  isRevoked: boolean;
  isAccepted: boolean;
  acceptedBy: string | null;
}

export async function getInvitationByToken(
  rawToken: string
): Promise<{ invitation: InvitationDetails | null; error?: string }> {
  try {
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const service = createServiceClient();

    const { data, error } = await service
      .from("invitations")
      .select(`
        id,
        workspace_id,
        email,
        role,
        expires_at,
        accepted_at,
        accepted_by,
        revoked_at,
        workspaces!inner (
          id,
          name,
          slug,
          seal_hue,
          seat_limit
        ),
        profiles!invited_by (
          id,
          full_name,
          email
        )
      `)
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (error) {
      return { invitation: null, error: error.message };
    }

    if (!data) {
      return { invitation: null };
    }

    const ws = data.workspaces as any;
    const inviter = data.profiles as any;
    const now = new Date();
    const expiresAtDate = new Date(data.expires_at);

    return {
      invitation: {
        id: data.id,
        workspaceId: ws.id,
        workspaceName: ws.name,
        workspaceSlug: ws.slug,
        workspaceSealHue: ws.seal_hue,
        workspaceSeatLimit: ws.seat_limit,
        email: data.email,
        role: data.role as "admin" | "member" | "viewer",
        invitedByName: inviter?.full_name || inviter?.email || "An administrator",
        invitedByEmail: inviter?.email || "",
        expiresAt: data.expires_at,
        isExpired: expiresAtDate < now,
        isRevoked: data.revoked_at !== null,
        isAccepted: data.accepted_at !== null,
        acceptedBy: data.accepted_by,
      },
    };
  } catch (err: any) {
    return { invitation: null, error: err.message || "Failed to lookup invitation" };
  }
}

export async function acceptInvitation(
  rawToken: string,
  user: { id: string; email?: string | null }
): Promise<{ success: boolean; slug?: string; error?: string; status?: number }> {
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const service = createServiceClient();

  // 1. Fetch invitation with workspace details
  const { data: inv, error: fetchErr } = await service
    .from("invitations")
    .select(`
      id,
      workspace_id,
      email,
      role,
      expires_at,
      accepted_at,
      accepted_by,
      revoked_at,
      workspaces!inner (
        id,
        name,
        slug,
        seat_limit
      )
    `)
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (fetchErr || !inv) {
    return { success: false, error: "Invitation not found.", status: 404 };
  }

  const ws = inv.workspaces as any;

  // 2. Check already accepted
  if (inv.accepted_at) {
    if (inv.accepted_by === user.id) {
      // Idempotent acceptance by the same user
      return { success: true, slug: ws.slug };
    }
    return {
      success: false,
      error: "This invitation has already been accepted.",
      status: 410,
    };
  }

  // 3. Check revoked
  if (inv.revoked_at) {
    return {
      success: false,
      error: "This invitation was cancelled.",
      status: 410,
    };
  }

  // 4. Check expired
  if (new Date(inv.expires_at) < new Date()) {
    const formattedDate = new Date(inv.expires_at).toLocaleDateString("en-US", {
      day: "numeric",
      month: "long",
    });
    return {
      success: false,
      error: `This invitation expired on ${formattedDate}. Ask an administrator for a new one.`,
      status: 410,
    };
  }

  // 5. Check if user is already a member
  const { data: existingMember } = await service
    .from("memberships")
    .select("id")
    .eq("workspace_id", ws.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existingMember) {
    // Already member - mark invitation accepted idempotently
    await service
      .from("invitations")
      .update({ accepted_at: new Date().toISOString(), accepted_by: user.id })
      .eq("id", inv.id);
    return { success: true, slug: ws.slug };
  }

  // 6. Seat limit check (viewers do not consume a seat)
  if (inv.role !== "viewer") {
    const { count: memberCount } = await service
      .from("memberships")
      .select("*", { count: "exact", head: true })
      .eq("workspace_id", ws.id)
      .neq("role", "viewer");

    if ((memberCount || 0) >= ws.seat_limit) {
      return {
        success: false,
        error: `${ws.name} has used all ${ws.seat_limit} seats. Ask an admin to free one or upgrade the plan.`,
        status: 402,
      };
    }
  }

  // 7. Claim the invitation atomically before granting access. The checks above are advisory:
  // two accounts opening the same link at once both passed them and both joined on one invite.
  // This conditional UPDATE decides who gets it (never check-then-act).
  const { data: claimed, error: claimErr } = await service
    .from("invitations")
    .update({ accepted_at: new Date().toISOString(), accepted_by: user.id })
    .eq("id", inv.id)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .select("id");

  if (claimErr) {
    return { success: false, error: claimErr.message, status: 500 };
  }
  if (!claimed?.length) {
    return { success: false, error: "This invitation has already been accepted.", status: 410 };
  }

  // 8. Insert membership; release the claim if that fails so the invitation stays usable
  const { error: memErr } = await service.from("memberships").insert({
    workspace_id: ws.id,
    user_id: user.id,
    role: inv.role,
  });

  if (memErr) {
    await service
      .from("invitations")
      .update({ accepted_at: null, accepted_by: null })
      .eq("id", inv.id)
      .eq("accepted_by", user.id);
    return { success: false, error: memErr.message, status: 500 };
  }

  // 9. Audit log entry
  await service.from("audit_log").insert({
    workspace_id: ws.id,
    actor_id: user.id,
    actor_kind: "user",
    action: "member.join",
    target_type: "user",
    target_id: user.id,
    metadata: {
      role: inv.role,
      invited_email: inv.email,
      accepted_email: user.email || null,
    },
  });

  return { success: true, slug: ws.slug };
}
