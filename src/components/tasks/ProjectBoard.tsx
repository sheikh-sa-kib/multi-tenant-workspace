"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  createTaskAction,
  updateTaskStatusAction,
  deleteTaskAction,
} from "@/actions/tasks";
import { Plus, Trash2, ArrowLeft } from "lucide-react";
import { can, Role } from "@/lib/auth/can";

interface TaskItem {
  id: string;
  title: string;
  status: "todo" | "doing" | "done";
  assigneeId: string | null;
  assigneeName: string | null;
  createdBy: string;
  createdAt: string;
}

interface MemberOption {
  id: string;
  name: string;
}

interface ProjectBoardProps {
  slug: string;
  project: {
    id: string;
    name: string;
    description: string;
  };
  tasks: TaskItem[];
  members: MemberOption[];
  currentUser: {
    id: string;
    role: Role;
  };
  isReadOnly: boolean;
}

export function ProjectBoard({
  slug,
  project,
  tasks,
  members,
  currentUser,
  isReadOnly,
}: ProjectBoardProps) {
  const [isPending, startTransition] = useTransition();
  const [addingToCol, setAddingToCol] = useState<"todo" | "doing" | "done" | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newAssignee, setNewAssignee] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const canCreate = can(currentUser.role, "task.create") && !isReadOnly;

  const columns: Array<{ key: "todo" | "doing" | "done"; label: string }> = [
    { key: "todo", label: "To Do" },
    { key: "doing", label: "In Progress" },
    { key: "done", label: "Done" },
  ];

  function handleCreateTask(status: "todo" | "doing" | "done") {
    if (!newTitle.trim()) return;
    setError(null);

    const formData = new FormData();
    formData.append("projectId", project.id);
    formData.append("title", newTitle.trim());
    formData.append("status", status);
    if (newAssignee) {
      formData.append("assigneeId", newAssignee);
    }

    startTransition(async () => {
      try {
        await createTaskAction(slug, formData);
        setNewTitle("");
        setNewAssignee("");
        setAddingToCol(null);
      } catch (err: any) {
        setError(err.message || "Failed to create task");
      }
    });
  }

  function handleStatusChange(
    taskId: string,
    newStatus: "todo" | "doing" | "done"
  ) {
    setError(null);
    startTransition(async () => {
      try {
        await updateTaskStatusAction(slug, taskId, project.id, newStatus);
      } catch (err: any) {
        setError(err.message || "Failed to update task");
      }
    });
  }

  function handleDelete(taskId: string) {
    if (!confirm("Delete this task?")) return;
    setError(null);
    startTransition(async () => {
      try {
        await deleteTaskAction(slug, taskId, project.id);
      } catch (err: any) {
        setError(err.message || "Failed to delete task");
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Header & Back link */}
      <div>
        <Link
          href={`/w/${slug}/projects`}
          className="inline-flex items-center gap-1.5 text-xs text-[var(--color-ink-3)] hover:text-[var(--color-ink)] mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Projects
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-[var(--color-rule)] pb-4">
          <div>
            <h1 className="font-serif text-2xl font-semibold text-[var(--color-ink)]">
              {project.name}
            </h1>
            {project.description && (
              <p className="text-xs text-[var(--color-ink-2)] mt-1 max-w-2xl leading-relaxed">
                {project.description}
              </p>
            )}
          </div>
          <div className="text-xs text-[var(--color-ink-3)] tabular-nums">
            {tasks.length} total task{tasks.length === 1 ? "" : "s"}
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 bg-red-50 border border-red-200 text-red-900 text-xs rounded-[var(--radius-sm)]"
        >
          {error}
        </div>
      )}

      {/* 3-column Board */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {columns.map(({ key, label }) => {
          const colTasks = tasks.filter((t) => t.status === key);

          return (
            <div
              key={key}
              className="bg-[var(--color-floor-2)]/60 border border-[var(--color-rule)] rounded-[var(--radius-md)] p-4 flex flex-col min-h-[400px]"
            >
              {/* Column header */}
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--color-rule)]">
                <div className="flex items-center gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink)]">
                    {label}
                  </h2>
                  <span className="text-[11px] font-mono text-[var(--color-ink-3)] px-1.5 py-0.2 bg-[var(--color-wall)] rounded-[var(--radius-sm)] border border-[var(--color-rule)]">
                    {colTasks.length}
                  </span>
                </div>

                {canCreate && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingToCol(addingToCol === key ? null : key);
                      setNewTitle("");
                    }}
                    className="p-1 text-[var(--color-ink-3)] hover:text-[var(--color-ink)] rounded-[var(--radius-sm)] cursor-pointer"
                    aria-label={`Add task to ${label}`}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Inline task creator */}
              {addingToCol === key && (
                <div className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] p-3 mb-3 shadow-xs space-y-2.5">
                  <input
                    type="text"
                    required
                    autoFocus
                    placeholder="Task title..."
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleCreateTask(key);
                      }
                      if (e.key === "Escape") setAddingToCol(null);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] text-[var(--color-ink)] focus:outline-none focus:border-[var(--color-focus)]"
                  />
                  <div className="flex items-center gap-2">
                    <select
                      value={newAssignee}
                      onChange={(e) => setNewAssignee(e.target.value)}
                      className="text-[11px] px-2 py-1 bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] text-[var(--color-ink-2)] focus:outline-none flex-1"
                    >
                      <option value="">Unassigned</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={isPending || !newTitle.trim()}
                      onClick={() => handleCreateTask(key)}
                      className="px-2.5 py-1 bg-[var(--color-ink)] text-[var(--color-on-dark)] text-[11px] font-medium rounded-[var(--radius-sm)] hover:opacity-90 cursor-pointer disabled:opacity-50"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingToCol(null)}
                      className="px-2 py-1 text-[11px] text-[var(--color-ink-3)] hover:text-[var(--color-ink)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Task list */}
              <div className="space-y-2.5 flex-1">
                {colTasks.length === 0 && addingToCol !== key && (
                  <div className="text-center py-8 text-xs text-[var(--color-ink-3)]">
                    No tasks
                  </div>
                )}

                {colTasks.map((task) => {
                  const isOwn =
                    task.createdBy === currentUser.id ||
                    task.assigneeId === currentUser.id;
                  const canEdit =
                    !isReadOnly &&
                    can(currentUser.role, "task.edit.own", {
                      isOwnResource: isOwn,
                    });
                  const canDelete =
                    !isReadOnly && can(currentUser.role, "task.delete");

                  return (
                    <div
                      key={task.id}
                      className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] p-3 shadow-2xs hover:border-[var(--color-rule-strong)] transition-all group"
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span className="text-xs font-medium text-[var(--color-ink)] leading-snug">
                          {task.title}
                        </span>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(task.id)}
                            className="text-[var(--color-ink-3)] hover:text-[var(--status-stop)] p-0.5 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                            aria-label="Delete task"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-[var(--color-rule)]/60 text-[11px]">
                        {/* Assignee */}
                        <div className="text-[var(--color-ink-3)] truncate max-w-[120px]">
                          {task.assigneeName ? (
                            <span className="font-medium text-[var(--color-ink-2)]">
                              {task.assigneeName}
                            </span>
                          ) : (
                            <span className="italic text-[var(--color-ink-3)]">
                              Unassigned
                            </span>
                          )}
                        </div>

                        {/* Status selector */}
                        {canEdit ? (
                          <select
                            value={task.status}
                            disabled={isPending}
                            onChange={(e) =>
                              handleStatusChange(
                                task.id,
                                e.target.value as "todo" | "doing" | "done"
                              )
                            }
                            className="px-1.5 py-0.5 bg-[var(--color-floor-2)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] text-[10px] text-[var(--color-ink-2)] font-medium cursor-pointer focus:outline-none"
                          >
                            <option value="todo">To Do</option>
                            <option value="doing">In Progress</option>
                            <option value="done">Done</option>
                          </select>
                        ) : (
                          <span className="text-[10px] uppercase tracking-wider text-[var(--color-ink-3)]">
                            {task.status}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
