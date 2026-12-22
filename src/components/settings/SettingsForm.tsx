"use client";

import { useState, useTransition } from "react";
import { updateWorkspaceAction, deleteWorkspaceAction } from "@/actions/workspaces";
import { Seal, TENANT_HUES } from "@/components/workspace/Seal";
import { Download } from "lucide-react";

interface SettingsFormProps {
  slug: string;
  workspace: {
    id: string;
    name: string;
    slug: string;
    seal_hue: number;
  };
  isOwner: boolean;
  isReadOnly: boolean;
}

export function SettingsForm({
  slug,
  workspace,
  isOwner,
  isReadOnly,
}: SettingsFormProps) {
  const [name, setName] = useState(workspace.name);
  const [selectedHue, setSelectedHue] = useState(workspace.seal_hue ?? 0);
  const [typedSlug, setTypedSlug] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaveError(null);
    setSaveSuccess(false);

    const formData = new FormData();
    formData.append("name", name);
    formData.append("seal_hue", selectedHue.toString());

    startTransition(async () => {
      const res = await updateWorkspaceAction(slug, formData);
      if (res?.error) {
        setSaveError(res.error);
      } else {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      }
    });
  }

  function handleDelete(e: React.FormEvent) {
    e.preventDefault();
    setDeleteError(null);

    if (typedSlug !== slug) {
      setDeleteError("Confirmation slug does not match.");
      return;
    }

    startTransition(async () => {
      const res = await deleteWorkspaceAction(slug, typedSlug);
      if (res?.error) {
        setDeleteError(res.error);
      }
    });
  }

  return (
    <div className="space-y-10 max-w-2xl">
      {/* General Settings */}
      <form onSubmit={handleSave} className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] p-6 shadow-xs space-y-6">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-3)]">
          General Settings
        </h2>

        {saveSuccess && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-[var(--radius-sm)]">
            Workspace settings saved successfully.
          </div>
        )}

        {saveError && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-900 text-xs rounded-[var(--radius-sm)]">
            {saveError}
          </div>
        )}

        {/* Workspace Name */}
        <div>
          <label
            htmlFor="workspace-name"
            className="block text-xs font-medium text-[var(--color-ink-2)] mb-1.5"
          >
            Workspace Name
          </label>
          <input
            id="workspace-name"
            type="text"
            required
            disabled={isReadOnly || isPending}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] focus:outline-none focus:border-[var(--color-focus)] text-[var(--color-ink)] disabled:opacity-50"
          />
        </div>

        {/* Seal Hue Selector */}
        <div>
          <label className="block text-xs font-medium text-[var(--color-ink-2)] mb-2">
            Tenant Seal & Accent Color
          </label>
          <div className="flex items-center gap-5 p-4 bg-[var(--color-floor-2)] rounded-[var(--radius-sm)] border border-[var(--color-rule)] mb-3">
            <Seal
              workspace={{
                id: workspace.id,
                name: name || "Workspace",
                seal_hue: selectedHue,
              }}
              size="lg"
            />
            <div className="text-xs text-[var(--color-ink-2)] space-y-0.5">
              <p className="font-medium text-[var(--color-ink)]">
                Seal Plate Preview
              </p>
              <p className="text-[11px] text-[var(--color-ink-3)]">
                Deterministic institutional monogram and rail tint.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-6 sm:grid-cols-12 gap-2">
            {TENANT_HUES.map((hue, index) => {
              const isSelected = selectedHue === index;
              return (
                <button
                  key={hue.name}
                  type="button"
                  disabled={isReadOnly || isPending}
                  onClick={() => setSelectedHue(index)}
                  className={`w-7 h-7 rounded-[var(--radius-sm)] cursor-pointer transition-transform relative ${
                    isSelected ? "ring-2 ring-[var(--color-focus)] ring-offset-2 scale-110" : "hover:scale-105"
                  }`}
                  style={{ backgroundColor: hue.hex }}
                  title={`${hue.name} (${hue.hex})`}
                  aria-label={`Select ${hue.name}`}
                />
              );
            })}
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={isReadOnly || isPending}
            className="py-2 px-4 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-xs font-medium rounded-[var(--radius-sm)] hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            {isPending ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>

      {/* Data Export */}
      <div className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] p-6 shadow-xs space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-3)]">
          Export Workspace Data
        </h2>
        <p className="text-xs text-[var(--color-ink-2)] leading-relaxed">
          Download an archival JSON file containing all projects, tasks, members, and audit history.
          Export remains available even if the workspace enters read-only mode.
        </p>

        <div>
          <a
            href={`/api/workspaces/${slug}/export`}
            download
            className="inline-flex items-center gap-1.5 py-2 px-3.5 bg-[var(--color-floor-2)] border border-[var(--color-rule)] text-[var(--color-ink)] text-xs font-medium rounded-[var(--radius-sm)] hover:bg-[var(--color-rule)] cursor-pointer shadow-2xs"
          >
            <Download className="w-3.5 h-3.5" />
            Download JSON export
          </a>
        </div>
      </div>

      {/* Danger Zone */}
      {isOwner && (
        <div className="bg-red-50/40 border border-red-200 rounded-[var(--radius-md)] p-6 shadow-xs space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--status-stop)]">
            Danger Zone
          </h2>
          <p className="text-xs text-[var(--color-ink-2)] leading-relaxed">
            Deleting this workspace will remove access for all members. Associated projects, tasks,
            and memberships will be soft-deleted. To confirm, type the slug{" "}
            <strong className="font-mono text-[var(--color-ink)]">{slug}</strong> below.
          </p>

          <form onSubmit={handleDelete} className="space-y-3">
            {deleteError && (
              <div
                role="alert"
                className="p-3 bg-red-100 border border-red-300 text-red-900 text-xs rounded-[var(--radius-sm)]"
              >
                {deleteError}
              </div>
            )}

            <div>
              <input
                type="text"
                required
                placeholder={slug}
                value={typedSlug}
                onChange={(e) => setTypedSlug(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[var(--color-wall)] border border-red-300 rounded-[var(--radius-sm)] focus:outline-none focus:border-[var(--status-stop)] font-mono text-[var(--color-ink)]"
              />
            </div>

            <button
              type="submit"
              disabled={isPending || typedSlug !== slug}
              className="py-2 px-4 bg-[var(--status-stop)] text-white text-xs font-medium rounded-[var(--radius-sm)] hover:opacity-90 cursor-pointer disabled:opacity-40"
            >
              {isPending ? "Deleting workspace..." : "Delete this workspace"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
