"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { CreateProjectDialog } from "./CreateProjectDialog";
import { deleteProjectAction } from "@/actions/projects";

interface ProjectItem {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  taskCount: number;
  completedTaskCount: number;
}

interface ProjectsClientPageProps {
  slug: string;
  projects: ProjectItem[];
  projectCount: number;
  projectLimit: number;
  canCreateProject: boolean;
  canDeleteProject: boolean;
  isReadOnly: boolean;
}

export function ProjectsClientPage({
  slug,
  projects,
  projectCount,
  projectLimit,
  canCreateProject,
  canDeleteProject,
  isReadOnly,
}: ProjectsClientPageProps) {
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  async function handleDelete(projectId: string, name: string) {
    if (!confirm(`Are you sure you want to delete "${name}"? All associated tasks will be permanently removed.`)) {
      return;
    }
    try {
      await deleteProjectAction(slug, projectId);
    } catch (err: any) {
      alert(err.message || "Failed to delete project");
    }
  }

  const limitDisplay = projectLimit >= 1_000_000 ? "Unlimited" : `${projectCount} of ${projectLimit} projects`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--color-rule)]">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[var(--color-ink)]">
            Projects
          </h1>
          <p className="text-xs text-[var(--color-ink-3)] mt-0.5 tabular-nums">
            {limitDisplay}
          </p>
        </div>

        <div>
          {canCreateProject && !isReadOnly && (
            <button
              type="button"
              onClick={() => setCreateDialogOpen(true)}
              className="inline-flex items-center gap-1.5 py-2 px-3.5 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-xs font-medium rounded-[var(--radius-sm)] hover:opacity-90 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              New project
            </button>
          )}
          {isReadOnly && (
            <span className="text-xs text-[var(--status-stop)] bg-red-50 border border-red-200 px-3 py-1.5 rounded-[var(--radius-sm)]">
              Read-only mode (writes paused)
            </span>
          )}
        </div>
      </div>

      {/* Projects List or Empty State */}
      {projects.length === 0 ? (
        <div className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] p-12 text-center">
          <p className="text-sm text-[var(--color-ink-2)] max-w-sm mx-auto mb-5">
            No projects yet. Projects keep work separate inside this workspace.
          </p>
          {canCreateProject && !isReadOnly && (
            <button
              type="button"
              onClick={() => setCreateDialogOpen(true)}
              className="inline-flex items-center gap-1.5 py-2 px-4 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-xs font-medium rounded-[var(--radius-sm)] hover:opacity-90 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create your first project
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((proj) => (
            <div
              key={proj.id}
              className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] p-5 hover:border-[var(--color-rule-strong)] transition-all flex flex-col justify-between group shadow-2xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <Link
                    href={`/w/${slug}/projects/${proj.id}`}
                    className="font-serif text-lg font-semibold text-[var(--color-ink)] hover:underline flex-1"
                  >
                    {proj.name}
                  </Link>

                  {canDeleteProject && !isReadOnly && (
                    <button
                      type="button"
                      onClick={() => handleDelete(proj.id, proj.name)}
                      className="text-[var(--color-ink-3)] hover:text-[var(--status-stop)] p-1 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      title="Delete project"
                      aria-label={`Delete ${proj.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {proj.description && (
                  <p className="text-xs text-[var(--color-ink-2)] line-clamp-2 mb-4 leading-relaxed">
                    {proj.description}
                  </p>
                )}
              </div>

              <div className="pt-4 border-t border-[var(--color-rule)] flex items-center justify-between text-xs text-[var(--color-ink-3)]">
                <span className="tabular-nums">
                  {proj.taskCount === 0
                    ? "No tasks"
                    : `${proj.completedTaskCount} of ${proj.taskCount} done`}
                </span>
                <Link
                  href={`/w/${slug}/projects/${proj.id}`}
                  className="font-medium text-[var(--color-ink)] hover:underline text-xs"
                >
                  View board &rarr;
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <CreateProjectDialog
        slug={slug}
        isOpen={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
      />
    </div>
  );
}
