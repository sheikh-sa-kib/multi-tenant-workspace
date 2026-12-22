import { requireTenant } from "@/lib/auth/tenant";
import { createClient } from "@/lib/supabase/server";
import { can, Role } from "@/lib/auth/can";
import { capabilities } from "@/lib/billing/entitlements";
import { MembersClientPage } from "@/components/members/MembersClientPage";

interface MembersPageProps {
  params: Promise<{ slug: string }>;
}

export default async function MembersPage({ params }: MembersPageProps) {
  const { slug } = await params;
  const { workspace, role, user } = await requireTenant(slug);
  const supabase = await createClient();

  // Fetch members
  const { data: rawMembers } = await supabase
    .from("memberships")
    .select(`
      user_id,
      role,
      created_at,
      profiles:user_id (
        full_name,
        email
      )
    `)
    .eq("workspace_id", workspace.id)
    .order("created_at", { ascending: true });

  const members = (rawMembers || []).map((m: any) => ({
    userId: m.user_id,
    fullName: m.profiles?.full_name || "",
    email: m.profiles?.email || "",
    role: m.role as Role,
    joinedAt: m.created_at,
  }));

  // Fetch pending invitations if actor can invite
  let invitations: Array<{
    id: string;
    email: string;
    role: string;
    createdAt: string;
    expiresAt: string;
  }> = [];

  if (can(role, "member.invite")) {
    const { data: rawInvites } = await supabase
      .from("invitations")
      .select("id, email, role, created_at, expires_at")
      .eq("workspace_id", workspace.id)
      .is("accepted_at", null)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false });

    invitations = (rawInvites || []).map((i: any) => ({
      id: i.id,
      email: i.email,
      role: i.role,
      createdAt: i.created_at,
      expiresAt: i.expires_at,
    }));
  }

  const caps = capabilities(workspace.subscription_status);
  const nonViewerCount = members.filter((m) => m.role !== "viewer").length;
  const canInvite = can(role, "member.invite") && caps.canInvite;
  const canInviteAdmin = can(role, "member.invite.admin") && caps.canInvite;

  return (
    <MembersClientPage
      slug={slug}
      currentUser={{ id: user.id, role }}
      members={members}
      invitations={invitations}
      seatLimit={workspace.seat_limit}
      nonViewerCount={nonViewerCount}
      canInvite={canInvite}
      canInviteAdmin={canInviteAdmin}
      canInviteSuspendedMessage={
        !caps.canInvite ? "Invitations are suspended while billing is past due or unpaid." : null
      }
    />
  );
}
