"use client";

import { useState } from "react";
import { MemberRow } from "./MemberRow";
import { PendingInviteRow } from "./PendingInviteRow";
import { InviteMemberDialog } from "./InviteMemberDialog";
import { Plus } from "lucide-react";
import { can, Role } from "@/lib/auth/can";

interface MembersClientPageProps {
  slug: string;
  currentUser: {
    id: string;
    role: Role;
  };
  members: Array<{
    userId: string;
    fullName: string;
    email: string;
    role: Role;
    joinedAt: string;
  }>;
  invitations: Array<{
    id: string;
    email: string;
    role: string;
    createdAt: string;
    expiresAt: string;
  }>;
  seatLimit: number;
  nonViewerCount: number;
  canInvite: boolean;
  canInviteAdmin: boolean;
  canInviteSuspendedMessage?: string | null;
}

export function MembersClientPage({
  slug,
  currentUser,
  members,
  invitations,
  seatLimit,
  nonViewerCount,
  canInvite,
  canInviteAdmin,
  canInviteSuspendedMessage,
}: MembersClientPageProps) {
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);

  return (
    <div className="space-y-6">
      {/* Top action header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--color-rule)]">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[var(--color-ink)]">
            People
          </h1>
          <p className="text-xs text-[var(--color-ink-3)] mt-0.5 tabular-nums">
            {nonViewerCount} of {seatLimit} seats used. Viewers don&apos;t use a seat.
          </p>
        </div>

        <div>
          {canInvite ? (
            <button
              type="button"
              onClick={() => setInviteDialogOpen(true)}
              className="inline-flex items-center gap-1.5 py-2 px-3.5 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-xs font-medium rounded-[var(--radius-sm)] hover:opacity-90 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Invite someone
            </button>
          ) : canInviteSuspendedMessage ? (
            <span
              className="text-xs text-[var(--status-warn)] bg-[var(--color-floor-2)] px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--color-rule)] inline-block"
              title={canInviteSuspendedMessage}
            >
              Invitations paused
            </span>
          ) : null}
        </div>
      </div>

      {/* Members table */}
      <div className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--color-rule)] bg-[var(--color-floor)] text-[11px] font-medium text-[var(--color-ink-3)] uppercase tracking-wider">
                <th className="py-2.5 px-4">Name</th>
                <th className="py-2.5 px-4">Email</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4">Joined</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const canChangeRole =
                  member.userId !== currentUser.id &&
                  can(currentUser.role, "member.role.change", {
                    targetRole: member.role,
                  });

                const canRemove =
                  member.userId !== currentUser.id &&
                  can(currentUser.role, "member.remove", {
                    targetRole: member.role,
                  });

                const canTransferOwnership =
                  currentUser.role === "owner" && member.role !== "owner";

                return (
                  <MemberRow
                    key={member.userId}
                    slug={slug}
                    member={member}
                    currentUser={currentUser}
                    canChangeRole={canChangeRole}
                    canRemove={canRemove}
                    canTransferOwnership={canTransferOwnership}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pending Invitations */}
      {invitations.length > 0 && (
        <div className="space-y-3 pt-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-3)] px-1">
            Pending ({invitations.length})
          </h2>
          <div className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <tbody>
                  {invitations.map((inv) => (
                    <PendingInviteRow
                      key={inv.id}
                      slug={slug}
                      invitation={inv}
                      canRevoke={can(currentUser.role, "member.invite")}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Invite dialog modal */}
      <InviteMemberDialog
        slug={slug}
        canInviteAdmin={canInviteAdmin}
        isOpen={inviteDialogOpen}
        onClose={() => setInviteDialogOpen(false)}
      />
    </div>
  );
}
