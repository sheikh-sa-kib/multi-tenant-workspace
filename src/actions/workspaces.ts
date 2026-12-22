"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireTenant } from "@/lib/auth/tenant";
import { assertCan } from "@/lib/auth/can";
import { assertWritable } from "@/lib/billing/entitlements";
import { z } from "zod";

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1).max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/, {
      message: "Slug must be 3-40 lowercase characters, numbers, and hyphens.",
    }),
});

export async function createWorkspaceAction(formData: FormData): Promise<void> {
  const name = formData.get("name") as string;
  const rawSlug = formData.get("slug") as string;

  const parsed = createWorkspaceSchema.safeParse({
    name,
    slug: rawSlug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30),
  });

  if (!parsed.success) {
    redirect(`/onboarding?error=${encodeURIComponent(parsed.error.errors[0]?.message || "Validation failed")}`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/sign-in");
  }

  // Atomic function inserting workspace + owner membership + audit log
  const { error } = await supabase.rpc("create_workspace", {
    p_name: parsed.data.name,
    p_slug: parsed.data.slug,
  });

  if (error) {
    if (error.code === "23505") {
      redirect(`/onboarding?error=${encodeURIComponent(`The workspace slug "${parsed.data.slug}" is already taken.`)}`);
    }
    redirect(`/onboarding?error=${encodeURIComponent(error.message)}`);
  }

  redirect(`/w/${parsed.data.slug}`);
}

export async function updateWorkspaceAction(slug: string, formData: FormData) {
  const { workspace, role } = await requireTenant(slug);
  assertCan(role, "workspace.update");
  assertWritable(workspace);

  const name = formData.get("name") as string;
  const sealHue = parseInt(formData.get("seal_hue") as string, 10);

  if (!name || name.trim().length === 0) {
    return { error: "Name cannot be blank" };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("workspaces")
    .update({
      name: name.trim(),
      seal_hue: isNaN(sealHue) ? workspace.seal_hue : Math.abs(sealHue) % 12,
      updated_at: new Date().toISOString(),
    })
    .eq("id", workspace.id);

  if (error) return { error: error.message };

  await supabase.from("audit_log").insert({
    workspace_id: workspace.id,
    action: "workspace.update",
    target_type: "workspace",
    target_id: workspace.id,
    metadata: { name },
  });

  revalidatePath(`/w/${slug}/settings`);
  revalidatePath(`/w/${slug}`);
  return { success: true };
}

export async function deleteWorkspaceAction(slug: string, confirmationSlug: string) {
  const { workspace, role } = await requireTenant(slug);
  assertCan(role, "workspace.delete"); // Owner only

  if (confirmationSlug !== slug) {
    return { error: "Typed confirmation slug does not match." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("workspaces")
    .update({
      deleted_at: new Date().toISOString(),
    })
    .eq("id", workspace.id);

  if (error) return { error: error.message };

  redirect("/w");
}

export async function transferOwnershipAction(slug: string, newOwnerUserId: string, confirmationSlug: string) {
  const { workspace, role } = await requireTenant(slug);
  assertCan(role, "workspace.ownership.transfer"); // Owner only

  if (confirmationSlug !== slug) {
    return { error: "Typed confirmation slug does not match." };
  }

  const supabase = await createClient();

  // One atomic DB call (demote, then promote). Two separate updates could leave the workspace
  // ownerless, and RLS no longer lets anyone but this function touch the owner row.
  const { error: transferErr } = await supabase.rpc("transfer_ownership", {
    p_workspace: workspace.id,
    p_new_owner: newOwnerUserId,
  });

  if (transferErr) return { error: transferErr.message };

  await supabase.from("audit_log").insert({
    workspace_id: workspace.id,
    action: "workspace.ownership.transfer",
    target_type: "user",
    target_id: newOwnerUserId,
  });

  revalidatePath(`/w/${slug}/members`);
  return { success: true };
}
