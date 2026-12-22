"use client";

import { useState, useTransition } from "react";
import { createProjectAction } from "@/actions/projects";
import { X } from "lucide-react";

interface CreateProjectDialogProps {
  slug: string;
  isOpen: boolean;
  onClose: () => void;
}

export function CreateProjectDialog({
  slug,
  isOpen,
  onClose,
}: CreateProjectDialogProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        await createProjectAction(slug, formData);
        onClose();
      } catch (err: any) {
        setError(err.message || "Failed to create project");
      }
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-project-title"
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
          id="create-project-title"
          className="font-serif text-xl font-semibold text-[var(--color-ink)] mb-1"
        >
          New project
        </h2>
        <p className="text-xs text-[var(--color-ink-3)] mb-4">
          Projects keep work and tasks organized within this workspace.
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
              htmlFor="name"
              className="block text-xs font-medium text-[var(--color-ink-2)] mb-1.5"
            >
              Project name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              required
              maxLength={120}
              placeholder="e.g. Q4 Migration, Mobile App"
              className="w-full px-3 py-2 text-sm bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] focus:outline-none focus:border-[var(--color-focus)] focus:ring-1 focus:ring-[var(--color-focus)] text-[var(--color-ink)]"
            />
          </div>

          <div>
            <label
              htmlFor="description"
              className="block text-xs font-medium text-[var(--color-ink-2)] mb-1.5"
            >
              Description (optional)
            </label>
            <textarea
              id="description"
              name="description"
              rows={3}
              placeholder="Brief summary of the project goals..."
              className="w-full px-3 py-2 text-sm bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] focus:outline-none focus:border-[var(--color-focus)] focus:ring-1 focus:ring-[var(--color-focus)] text-[var(--color-ink)]"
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
              disabled={isPending}
              className="py-2 px-4 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-xs font-medium rounded-[var(--radius-sm)] hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              {isPending ? "Creating..." : "Create project"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
