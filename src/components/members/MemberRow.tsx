"use client";

import { useState, useTransition } from "react";
import { changeMemberRoleAction, removeMemberAction } from "@/actions/members";
import { TransferOwnershipDialog } from "./TransferOwnershipDialog";
import { MoreHorizontal } from "lucide-react";

interface MemberRowProps {
  slug: string;
  member: {
    userId: string;
    fullName: string;
    email: string;
    role: "owner" | "admin" | "member" | "viewer";
    joinedAt: string;
  };
  currentUser: {
    id: string;
    role: "owner" | "admin" | "member" | "viewer";
  };
  canChangeRole: boolean;
  canRemove: boolean;
  canTransferOwnership: boolean;
}

export function MemberRow({
  slug,
  member,
  currentUser,
  canChangeRole,
  canRemove,
  canTransferOwnership,
}: MemberRowProps) {
  const [isPending, startTransition] = useTransition();
  const [menuOpen, setMenuOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSelf = member.userId === currentUser.id;

  const initials = (member.fullName || member.email || "??")
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const formattedDate = new Date(member.joinedAt).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
  });

  function handleRoleChange(newRole: "admin" | "member" | "viewer") {
    setError(null);
    startTransition(async () => {
      const res = await changeMemberRoleAction(slug, member.userId, newRole);
      if (res?.error) {
        setError(res.error);
      }
    });
  }

  function handleRemove() {
    if (!confirm(`Are you sure you want to remove ${member.fullName || member.email}?`)) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await removeMemberAction(slug, member.userId);
      if (res?.error) {
        setError(res.error);
      }
    });
  }

  return (
    <>
      <tr className="border-b border-[var(--color-rule)] hover:bg-[var(--color-floor)] transition-colors">
        {/* Name & Initials */}
        <td className="py-3 px-4">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-[var(--radius-sm)] bg-[var(--color-floor-2)] text-[var(--color-ink-2)] text-xs font-semibold flex items-center justify-center font-serif border border-[var(--color-rule)]">
              {initials}
            </div>
            <div>
              <div className="text-sm font-medium text-[var(--color-ink)] flex items-center gap-1.5">
                <span>{member.fullName || member.email.split("@")[0]}</span>
                {isSelf && (
                  <span className="text-[10px] text-[var(--color-ink-3)] bg-[var(--color-floor-2)] px-1.5 py-0.5 rounded-[var(--radius-sm)] border border-[var(--color-rule)]">
                    You
                  </span>
                )}
              </div>
              {error && <div className="text-[11px] text-[var(--status-stop)]">{error}</div>}
            </div>
          </div>
        </td>

        {/* Email */}
        <td className="py-3 px-4 text-sm text-[var(--color-ink-2)] font-mono text-xs">
          {member.email}
        </td>

        {/* Role */}
        <td className="py-3 px-4 text-sm">
          {canChangeRole ? (
            <select
              value={member.role}
              disabled={isPending}
              onChange={(e) =>
                handleRoleChange(e.target.value as "admin" | "member" | "viewer")
              }
              className="px-2 py-1 text-xs font-medium bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-focus)] cursor-pointer"
            >
              {currentUser.role === "owner" && <option value="admin">Admin</option>}
              {currentUser.role === "admin" && member.role === "admin" && (
                <option value="admin">Admin</option>
              )}
              <option value="member">Member</option>
              <option value="viewer">Viewer</option>
            </select>
          ) : (
            <span className="text-xs font-medium text-[var(--color-ink-2)] capitalize">
              {member.role}
            </span>
          )}
        </td>

        {/* Joined Date */}
        <td className="py-3 px-4 text-xs text-[var(--color-ink-3)] whitespace-nowrap">
          joined {formattedDate}
        </td>

        {/* Actions Menu */}
        <td className="py-3 px-4 text-right relative">
          {(canRemove || canTransferOwnership) && (
            <div className="inline-block text-left">
              <button
                type="button"
                onClick={() => setMenuOpen(!menuOpen)}
                className="p-1 rounded-[var(--radius-sm)] text-[var(--color-ink-3)] hover:text-[var(--color-ink)] hover:bg-[var(--color-floor-2)] cursor-pointer"
                aria-label="Member options"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setMenuOpen(false)}
                  />
                  <div className="absolute right-4 mt-1 w-44 bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] shadow-lg z-30 py-1 text-left">
                    {canTransferOwnership && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setTransferOpen(true);
                        }}
                        className="w-full text-left px-3 py-1.5 text-xs text-[var(--color-ink)] hover:bg-[var(--color-floor-2)] cursor-pointer"
                      >
                        Transfer ownership
                      </button>
                    )}
                    {canRemove && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          handleRemove();
                        }}
                        className="w-full text-left px-3 py-1.5 text-xs text-[var(--status-stop)] hover:bg-red-50 cursor-pointer"
                      >
                        Remove from workspace
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </td>
      </tr>

      {transferOpen && (
        <TransferOwnershipDialog
          slug={slug}
          targetUser={{
            id: member.userId,
            name: member.fullName,
            email: member.email,
          }}
          isOpen={transferOpen}
          onClose={() => setTransferOpen(false)}
        />
      )}
    </>
  );
}
