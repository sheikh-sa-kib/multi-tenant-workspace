"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireTenant } from "@/lib/auth/tenant";
import { assertCan } from "@/lib/auth/can";
import { assertWritable } from "@/lib/billing/entitlements";
import { z } from "zod";

const createTaskSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().trim().min(1, "Title is required").max(200),
  status: z.enum(["todo", "doing", "done"]).default("todo"),
  assigneeId: z.string().uuid().optional().nullable(),
});

export async function createTaskAction(slug: string, formData: FormData) {
  // 1. Tenant + membership
  const { workspace, role, user } = await requireTenant(slug);

  // 2. RBAC
  assertCan(role, "task.create");

  // 3. Validation
  const parsed = createTaskSchema.parse({
    projectId: formData.get("projectId"),
    title: formData.get("title"),
    status: formData.get("status") || "todo",
    assigneeId: formData.get("assigneeId") || null,
  });

  // 4. Billing capability
  assertWritable(workspace);

  // 5. Entitlement (tasks have no separate plan quota, but check workspace write status)
  const supabase = await createClient();

  // 6. Database write (workspace_id denormalized on tasks, checked by trigger)
  const { data: row, error } = await supabase
    .from("tasks")
    .insert({
      workspace_id: workspace.id,
      project_id: parsed.projectId,
      title: parsed.title,
      status: parsed.status,
      assignee_id: parsed.assigneeId,
      created_by: user.id,
    })
    .select()
    .single();

  if (error) throw error;

  // 7. Audit log
  await supabase.from("audit_log").insert({
    workspace_id: workspace.id,
    actor_id: user.id,
    action: "task.create",
    target_type: "task",
    target_id: row.id,
    metadata: { title: row.title, project_id: row.project_id },
  });

  revalidatePath(`/w/${slug}/projects/${parsed.projectId}`);
  revalidatePath(`/w/${slug}/projects`);
  return row;
}

export async function updateTaskStatusAction(
  slug: string,
  taskId: string,
  projectId: string,
  newStatus: "todo" | "doing" | "done"
) {
  const { workspace, role, user } = await requireTenant(slug);
  assertWritable(workspace);

  const supabase = await createClient();

  // Check task ownership / assignment if member
  const { data: existingTask } = await supabase
    .from("tasks")
    .select("created_by, assignee_id, title")
    .eq("id", taskId)
    .eq("workspace_id", workspace.id)
    .single();

  if (!existingTask) throw new Error("Task not found");

  const isOwn =
    existingTask.created_by === user.id || existingTask.assignee_id === user.id;

  assertCan(role, "task.edit.own", { isOwnResource: isOwn });

  const { error } = await supabase
    .from("tasks")
    .update({ status: newStatus, updated_at: new Date().toISOString() })
    .eq("id", taskId)
    .eq("workspace_id", workspace.id);

  if (error) throw error;

  await supabase.from("audit_log").insert({
    workspace_id: workspace.id,
    actor_id: user.id,
    action: "task.edit",
    target_type: "task",
    target_id: taskId,
    metadata: { title: existingTask.title, status: newStatus },
  });

  revalidatePath(`/w/${slug}/projects/${projectId}`);
  return { success: true };
}

export async function deleteTaskAction(slug: string, taskId: string, projectId: string) {
  const { workspace, role, user } = await requireTenant(slug);
  assertCan(role, "task.delete");
  assertWritable(workspace);

  const supabase = await createClient();

  const { error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", taskId)
    .eq("workspace_id", workspace.id);

  if (error) throw error;

  await supabase.from("audit_log").insert({
    workspace_id: workspace.id,
    actor_id: user.id,
    action: "task.delete",
    target_type: "task",
    target_id: taskId,
  });

  revalidatePath(`/w/${slug}/projects/${projectId}`);
  return { success: true };
}
