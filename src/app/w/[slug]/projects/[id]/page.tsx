import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/auth/tenant";
import { createClient } from "@/lib/supabase/server";
import { capabilities } from "@/lib/billing/entitlements";
import { ProjectBoard } from "@/components/tasks/ProjectBoard";

interface ProjectDetailPageProps {
  params: Promise<{ slug: string; id: string }>;
}

export default async function ProjectDetailPage({ params }: ProjectDetailPageProps) {
  const { slug, id: projectId } = await params;
  const { workspace, role, user } = await requireTenant(slug);
  const supabase = await createClient();

  // Fetch project — RLS and workspace_id guard
  const { data: project } = await supabase
    .from("projects")
    .select("id, name, description")
    .eq("id", projectId)
    .eq("workspace_id", workspace.id)
    .is("archived_at", null)
    .maybeSingle();

  if (!project) notFound();

  // Fetch tasks
  const { data: rawTasks } = await supabase
    .from("tasks")
    .select(`
      id,
      title,
      status,
      assignee_id,
      created_by,
      created_at,
      profiles:assignee_id (
        full_name,
        email
      )
    `)
    .eq("project_id", projectId)
    .eq("workspace_id", workspace.id)
    .order("created_at", { ascending: true });

  const tasks = (rawTasks || []).map((t: any) => ({
    id: t.id,
    title: t.title,
    status: t.status as "todo" | "doing" | "done",
    assigneeId: t.assignee_id,
    assigneeName: t.profiles?.full_name || t.profiles?.email || null,
    createdBy: t.created_by,
    createdAt: t.created_at,
  }));

  // Fetch members for assignee dropdown
  const { data: rawMembers } = await supabase
    .from("memberships")
    .select(`
      user_id,
      profiles:user_id (
        full_name,
        email
      )
    `)
    .eq("workspace_id", workspace.id);

  const members = (rawMembers || []).map((m: any) => ({
    id: m.user_id,
    name: m.profiles?.full_name || m.profiles?.email || "Member",
  }));

  const caps = capabilities(workspace.subscription_status);

  return (
    <ProjectBoard
      slug={slug}
      project={project}
      tasks={tasks}
      members={members}
      currentUser={{ id: user.id, role }}
      isReadOnly={!caps.canWrite}
    />
  );
}
