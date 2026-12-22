"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireTenant } from "@/lib/auth/tenant";
import { assertCan, Role } from "@/lib/auth/can";
import { assertWritable } from "@/lib/billing/entitlements";
import crypto from "crypto";
import { z } from "zod";

const inviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(["admin", "member", "viewer"]),
});

export async function inviteMemberAction(slug: string, formData: FormData) {
  const { workspace, role, user } = await requireTenant(slug);

  const parsed = inviteSchema.parse({
    email: formData.get("email"),
    role: formData.get("role"),
  });

  if (parsed.role === "admin") {
    assertCan(role, "member.invite.admin");
  } else {
    assertCan(role, "member.invite");
  }

  assertWritable(workspace);

  const supabase = await createClient();

  // 1. Check if user is already a member
  const { data: existingProfile } = await supabase
    .from("profiles")
    .select("id")
    .eq("email", parsed.email.toLowerCase())
    .maybeSingle();

  if (existingProfile) {
    const { data: existingMember } = await supabase
      .from("memberships")
      .select("id")
      .eq("workspace_id", workspace.id)
      .eq("user_id", existingProfile.id)
      .maybeSingle();

    if (existingMember) {
      return { error: `${parsed.email} is already a member of this workspace.` };
    }
  }

  // 2. Check seat availability if role is not viewer (Viewers do not consume a seat)
  if (parsed.role !== "viewer") {
    const { data: seatCheck, error: seatErr } = await supabase.rpc(
      "claim_seat_check",
      { p_workspace: workspace.id }
    );

    if (seatErr || !seatCheck?.ok) {
      return {
        error: `SEAT_LIMIT_REACHED: Your plan includes ${seatCheck?.limit || workspace.seat_limit} seats and all are in use (including pending invitations). Upgrade your plan or free a seat.`,
      };
    }
  }

  // 3. Generate 32 bytes CSPRNG token; store sha256 hash ONLY (Rules.md §7)
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 86400 * 1000).toISOString(); // 7-day expiry

  const { error: insErr } = await supabase.from("invitations").insert({
    workspace_id: workspace.id,
    email: parsed.email.toLowerCase(),
    role: parsed.role,
    token_hash: tokenHash,
    invited_by: user.id,
    expires_at: expiresAt,
  });

  if (insErr) {
    if (insErr.code === "23505") {
      return { error: "An active invitation for this email address is already pending." };
    }
    return { error: insErr.message };
  }

  // 4. Audit
  await supabase.from("audit_log").insert({
    workspace_id: workspace.id,
    actor_id: user.id,
    action: "member.invite",
    target_type: "invitation",
    target_id: parsed.email.toLowerCase(),
    metadata: { role: parsed.role },
  });

  revalidatePath(`/w/${slug}/members`);

  // Return invite link for immediate testing affordance
  const inviteLink = `${process.env.APP_URL || "http://localhost:3000"}/accept-invite/${rawToken}`;
  return { success: true, inviteLink, email: parsed.email };
}

export async function revokeInvitationAction(slug: string, invitationId: string) {
  const { workspace, role, user } = await requireTenant(slug);
  assertCan(role, "member.invite");

  const supabase = await createClient();
  const { data: inv } = await supabase
    .from("invitations")
    .select("email")
    .eq("id", invitationId)
    .eq("workspace_id", workspace.id)
    .single();

  const { error } = await supabase
    .from("invitations")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", invitationId)
    .eq("workspace_id", workspace.id);

  if (error) return { error: error.message };

  await supabase.from("audit_log").insert({
    workspace_id: workspace.id,
    actor_id: user.id,
    action: "invitation.revoke",
    target_type: "invitation",
    target_id: inv?.email || invitationId,
  });

  revalidatePath(`/w/${slug}/members`);
  return { success: true };
}

export async function changeMemberRoleAction(
  slug: string,
  targetUserId: string,
  newRole: "admin" | "member" | "viewer"
) {
  const { workspace, role: actorRole, user } = await requireTenant(slug);

  const supabase = await createClient();
  const { data: targetMem } = await supabase
    .from("memberships")
    .select("role, profiles(full_name)")
    .eq("workspace_id", workspace.id)
    .eq("user_id", targetUserId)
    .single();

  if (!targetMem) return { error: "Member not found" };

  const targetRole = targetMem.role as Role;

  // RBAC validation: admin cannot act on owner or another admin
  assertCan(actorRole, "member.role.change", { targetRole });

  if (targetRole === "owner") {
    return { error: "LAST_OWNER: Cannot change the role of the workspace owner. Use transfer ownership instead." };
  }

  // If changing viewer to member/admin, check seat limits
  if (targetRole === "viewer" && (newRole === "member" || newRole === "admin")) {
    const { data: seatCheck } = await supabase.rpc("claim_seat_check", {
      p_workspace: workspace.id,
    });
    if (!seatCheck?.ok) {
      return {
        error: `SEAT_LIMIT_REACHED: Changing this viewer to ${newRole} would exceed your ${workspace.seat_limit} seat limit.`,
      };
    }
  }

  const { error } = await supabase
    .from("memberships")
    .update({ role: newRole })
    .eq("workspace_id", workspace.id)
    .eq("user_id", targetUserId);

  if (error) return { error: error.message };

  await supabase.from("audit_log").insert({
    workspace_id: workspace.id,
    actor_id: user.id,
    action: "member.role.change",
    target_type: "user",
    target_id: targetUserId,
    metadata: {
      target_name: (targetMem.profiles as any)?.full_name || targetUserId,
      from: targetRole,
      to: newRole,
    },
  });

  revalidatePath(`/w/${slug}/members`);
  return { success: true };
}

export async function removeMemberAction(slug: string, targetUserId: string) {
  const { workspace, role: actorRole, user } = await requireTenant(slug);

  const supabase = await createClient();
  const { data: targetMem } = await supabase
    .from("memberships")
    .select("role, profiles(full_name)")
    .eq("workspace_id", workspace.id)
    .eq("user_id", targetUserId)
    .single();

  if (!targetMem) return { error: "Member not found" };

  const targetRole = targetMem.role as Role;
  assertCan(actorRole, "member.remove", { targetRole });

  if (targetRole === "owner") {
    return { error: "Cannot remove the workspace owner." };
  }

  const { error } = await supabase
    .from("memberships")
    .delete()
    .eq("workspace_id", workspace.id)
    .eq("user_id", targetUserId);

  if (error) return { error: error.message };

  await supabase.from("audit_log").insert({
    workspace_id: workspace.id,
    actor_id: user.id,
    action: "member.remove",
    target_type: "user",
    target_id: targetUserId,
    metadata: {
      target_name: (targetMem.profiles as any)?.full_name || targetUserId,
    },
  });

  revalidatePath(`/w/${slug}/members`);
  return { success: true };
}

export async function leaveWorkspaceAction(slug: string) {
  const { workspace, role, user } = await requireTenant(slug);

  assertCan(role, "workspace.leave", {
    hasTransferredOwnership: role !== "owner",
  });

  const supabase = await createClient();
  // Log first: once the membership is gone, RLS refuses this user's audit insert
  await supabase.from("audit_log").insert({
    workspace_id: workspace.id,
    actor_id: user.id,
    action: "member.leave",
    target_type: "user",
    target_id: user.id,
  });

  const { error } = await supabase
    .from("memberships")
    .delete()
    .eq("workspace_id", workspace.id)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  redirect("/w");
}
