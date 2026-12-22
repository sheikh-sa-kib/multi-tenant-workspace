"use client";

import { useTransition } from "react";
import { revokeInvitationAction } from "@/actions/members";

interface PendingInviteRowProps {
  slug: string;
  invitation: {
    id: string;
    email: string;
    role: string;
    createdAt: string;
    expiresAt: string;
  };
  canRevoke: boolean;
}

export function PendingInviteRow({
  slug,
  invitation,
  canRevoke,
}: PendingInviteRowProps) {
  const [isPending, startTransition] = useTransition();

  const now = new Date().getTime();
  const createdDate = new Date(invitation.createdAt).getTime();
  const expiresDate = new Date(invitation.expiresAt).getTime();

  const daysAgo = Math.max(0, Math.floor((now - createdDate) / (1000 * 60 * 60 * 24)));
  const daysLeft = Math.max(0, Math.ceil((expiresDate - now) / (1000 * 60 * 60 * 24)));

  const timeText = `invited ${daysAgo === 0 ? "today" : `${daysAgo} day${daysAgo === 1 ? "" : "s"} ago`}, expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`;

  function handleRevoke() {
    if (!confirm(`Cancel invitation for ${invitation.email}?`)) return;
    startTransition(async () => {
      await revokeInvitationAction(slug, invitation.id);
    });
  }

  return (
    <tr className="border-b border-[var(--color-rule)] bg-[var(--color-floor)]/50">
      <td className="py-3 px-4 text-sm font-mono text-xs text-[var(--color-ink)]" colSpan={2}>
        {invitation.email}
      </td>
      <td className="py-3 px-4 text-xs font-medium text-[var(--color-ink-2)] capitalize">
        {invitation.role}
      </td>
      <td className="py-3 px-4 text-xs text-[var(--color-ink-3)] whitespace-nowrap">
        {timeText}
      </td>
      <td className="py-3 px-4 text-right">
        {canRevoke && (
          <button
            type="button"
            disabled={isPending}
            onClick={handleRevoke}
            className="text-xs text-[var(--status-stop)] hover:underline cursor-pointer disabled:opacity-50"
          >
            {isPending ? "Cancelling..." : "Revoke"}
          </button>
        )}
      </td>
    </tr>
  );
}
