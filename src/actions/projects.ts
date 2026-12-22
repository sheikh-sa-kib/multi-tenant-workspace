"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireTenant } from "@/lib/auth/tenant";
import { assertCan } from "@/lib/auth/can";
import { assertWritable } from "@/lib/billing/entitlements";
import { z } from "zod";

const createProjectSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  description: z.string().trim().default(""),
});

export async function createProjectAction(slug: string, formData: FormData) {
  // --- THE SEVEN-STEP MUTATION CHECKLIST (TechSpec §11) ---
  // 1. Tenant + membership resolution (re-verified from URL)
  const { workspace, role, user } = await requireTenant(slug);

  // 2. RBAC validation
  assertCan(role, "project.create");

  // 3. Input validation via Zod
  const parsed = createProjectSchema.parse({
    name: formData.get("name"),
    description: formData.get("description") || "",
  });

  // 4. Billing capability check (rejects writes if unpaid/canceled)
  assertWritable(workspace);

  // 5. Entitlement check (project quota)
  const supabase = await createClient();
  const { count: currentProjectCount } = await supabase
    .from("projects")
    .select("*", { count: "exact", head: true })
    .eq("workspace_id", workspace.id)
    .is("archived_at", null);

  if ((currentProjectCount || 0) >= workspace.project_limit) {
    const err = new Error(
      `PROJECT_LIMIT_REACHED: Your ${workspace.plan} plan includes ${workspace.project_limit} projects. Upgrade to create more.`
    );
    (err as any).status = 402;
    (err as any).code = "PROJECT_LIMIT_REACHED";
    throw err;
  }

  // 6. Database write (RLS is the backstop)
  const { data: row, error } = await supabase
    .from("projects")
    .insert({
      workspace_id: workspace.id,
      name: parsed.name,
      description: parsed.description,
      created_by: user.id,
    })
    .select()
    .single();

  if (error) throw error;

  // 7. Audit log entry
  await supabase.from("audit_log").insert({
    workspace_id: workspace.id,
    actor_id: user.id,
    actor_kind: "user",
    action: "project.create",
    target_type: "project",
    target_id: row.id,
    metadata: { name: row.name },
  });

  revalidatePath(`/w/${slug}/projects`);
  revalidatePath(`/w/${slug}`);
  return row;
}

export async function deleteProjectAction(slug: string, projectId: string) {
  const { workspace, role, user } = await requireTenant(slug);
  assertCan(role, "project.delete");
  assertWritable(workspace);

  const supabase = await createClient();

  const { data: proj } = await supabase
    .from("projects")
    .select("name")
    .eq("id", projectId)
    .eq("workspace_id", workspace.id)
    .single();

  const { error } = await supabase
    .from("projects")
    .delete()
    .eq("id", projectId)
    .eq("workspace_id", workspace.id);

  if (error) throw error;

  await supabase.from("audit_log").insert({
    workspace_id: workspace.id,
    actor_id: user.id,
    action: "project.delete",
    target_type: "project",
    target_id: projectId,
    metadata: { name: proj?.name || projectId },
  });

  revalidatePath(`/w/${slug}/projects`);
  return { success: true };
}
