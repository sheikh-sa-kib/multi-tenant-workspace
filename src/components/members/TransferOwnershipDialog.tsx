"use client";

import { useState, useTransition } from "react";
import { transferOwnershipAction } from "@/actions/workspaces";
import { X } from "lucide-react";

interface TransferOwnershipDialogProps {
  slug: string;
  targetUser: { id: string; name: string; email: string };
  isOpen: boolean;
  onClose: () => void;
}

export function TransferOwnershipDialog({
  slug,
  targetUser,
  isOpen,
  onClose,
}: TransferOwnershipDialogProps) {
  const [typedSlug, setTypedSlug] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await transferOwnershipAction(slug, targetUser.id, typedSlug);
      if (res?.error) {
        setError(res.error);
      } else {
        onClose();
      }
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-dialog-title"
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
          id="transfer-dialog-title"
          className="font-serif text-xl font-semibold text-[var(--color-ink)] mb-2"
        >
          Transfer Ownership
        </h2>
        <p className="text-xs text-[var(--color-ink-2)] mb-4 leading-relaxed">
          Transfer workspace ownership to{" "}
          <strong className="text-[var(--color-ink)]">{targetUser.name || targetUser.email}</strong>.
          You will remain an <strong>Admin</strong> of this workspace. This action cannot be undone by you.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-red-200 text-red-900 text-xs rounded-[var(--radius-sm)]"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="confirm-slug"
              className="block text-xs font-medium text-[var(--color-ink-2)] mb-1.5"
            >
              Type <span className="font-mono font-semibold text-[var(--color-ink)]">{slug}</span> to confirm:
            </label>
            <input
              id="confirm-slug"
              type="text"
              required
              value={typedSlug}
              onChange={(e) => setTypedSlug(e.target.value)}
              placeholder={slug}
              className="w-full px-3 py-2 text-sm bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] focus:outline-none focus:border-[var(--color-focus)] focus:ring-1 focus:ring-[var(--color-focus)] text-[var(--color-ink)] font-mono"
            />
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
              disabled={isPending || typedSlug !== slug}
              className="py-2 px-4 bg-[var(--status-stop)] text-white text-xs font-medium rounded-[var(--radius-sm)] hover:opacity-90 cursor-pointer disabled:opacity-40"
            >
              {isPending ? "Transferring..." : "Confirm Transfer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
