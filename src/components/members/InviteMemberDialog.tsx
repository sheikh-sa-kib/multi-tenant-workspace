"use client";

import { useState, useTransition } from "react";
import { inviteMemberAction } from "@/actions/members";
import { X, Check } from "lucide-react";

interface InviteMemberDialogProps {
  slug: string;
  canInviteAdmin: boolean;
  isOpen: boolean;
  onClose: () => void;
}

export function InviteMemberDialog({
  slug,
  canInviteAdmin,
  isOpen,
  onClose,
}: InviteMemberDialogProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [createdLink, setCreatedLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      const res = await inviteMemberAction(slug, formData);
      if (res?.error) {
        setError(res.error);
      } else if (res?.inviteLink) {
        setCreatedLink(res.inviteLink);
      }
    });
  }

  function handleCopy() {
    if (!createdLink) return;
    navigator.clipboard.writeText(createdLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4"
    >
      <div className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] max-w-md w-full p-6 shadow-xl relative animate-in fade-in zoom-in-95 duration-150">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-[var(--color-ink-3)] hover:text-[var(--color-ink)] p-1 rounded-[var(--radius-sm)] cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <h2
          id="invite-dialog-title"
          className="font-serif text-xl font-semibold text-[var(--color-ink)] mb-1"
        >
          Invite someone
        </h2>
        <p className="text-xs text-[var(--color-ink-3)] mb-5">
          Send an invitation to join this workspace. Invitations expire in 7 days.
        </p>

        {createdLink ? (
          <div className="space-y-4">
            <div className="p-3 bg-[var(--color-floor-2)] border border-[var(--color-rule)] rounded-[var(--radius-sm)]">
              <p className="text-xs font-medium text-[var(--color-ink)] mb-1">
                Invitation link created
              </p>
              <p className="text-[11px] text-[var(--color-ink-3)] break-all font-mono">
                {createdLink}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="flex-1 py-2 px-3 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-xs font-medium rounded-[var(--radius-sm)] flex items-center justify-center gap-1.5 hover:opacity-90 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Copied link
                  </>
                ) : (
                  "Copy link"
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreatedLink(null);
                  onClose();
                }}
                className="py-2 px-3 border border-[var(--color-rule)] text-[var(--color-ink)] text-xs font-medium rounded-[var(--radius-sm)] hover:bg-[var(--color-floor-2)] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 text-red-900 text-xs rounded-[var(--radius-sm)] leading-relaxed"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="email"
                className="block text-xs font-medium text-[var(--color-ink-2)] mb-1.5"
              >
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                placeholder="colleague@example.com"
                className="w-full px-3 py-2 text-sm bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] focus:outline-none focus:border-[var(--color-focus)] focus:ring-1 focus:ring-[var(--color-focus)] text-[var(--color-ink)] placeholder-[var(--color-ink-3)]"
              />
            </div>

            <div>
              <label
                htmlFor="role"
                className="block text-xs font-medium text-[var(--color-ink-2)] mb-1.5"
              >
                Role
              </label>
              <select
                id="role"
                name="role"
                defaultValue="member"
                className="w-full px-3 py-2 text-sm bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] focus:outline-none focus:border-[var(--color-focus)] focus:ring-1 focus:ring-[var(--color-focus)] text-[var(--color-ink)] cursor-pointer"
              >
                {canInviteAdmin && <option value="admin">Admin</option>}
                <option value="member">Member</option>
                <option value="viewer">Viewer (does not use a seat)</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isPending}
                className="py-2 px-4 border border-[var(--color-rule)] text-[var(--color-ink)] text-xs font-medium rounded-[var(--radius-sm)] hover:bg-[var(--color-floor-2)] cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="py-2 px-4 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-xs font-medium rounded-[var(--radius-sm)] hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                {isPending ? "Sending..." : "Send invitation"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
