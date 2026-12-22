import { requireTenant } from "@/lib/auth/tenant";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/auth/can";
import { capabilities } from "@/lib/billing/entitlements";
import { ProjectsClientPage } from "@/components/projects/ProjectsClientPage";

interface ProjectsPageProps {
  params: Promise<{ slug: string }>;
}

export default async function ProjectsPage({ params }: ProjectsPageProps) {
  const { slug } = await params;
  const { workspace, role } = await requireTenant(slug);
  const supabase = await createClient();

  // Fetch projects with task count
  const { data: rawProjects } = await supabase
    .from("projects")
    .select(`
      id,
      name,
      description,
      created_at,
      tasks (
        id,
        status
      )
    `)
    .eq("workspace_id", workspace.id)
    .is("archived_at", null)
    .order("created_at", { ascending: false });

  const projects = (rawProjects || []).map((p: any) => {
    const tasks = p.tasks || [];
    const completedTasks = tasks.filter((t: any) => t.status === "done");
    return {
      id: p.id,
      name: p.name,
      description: p.description || "",
      createdAt: p.created_at,
      taskCount: tasks.length,
      completedTaskCount: completedTasks.length,
    };
  });

  const caps = capabilities(workspace.subscription_status);
  const canCreate = can(role, "project.create");
  const canDelete = can(role, "project.delete");

  return (
    <ProjectsClientPage
      slug={slug}
      projects={projects}
      projectCount={projects.length}
      projectLimit={workspace.project_limit}
      canCreateProject={canCreate}
      canDeleteProject={canDelete}
      isReadOnly={!caps.canWrite}
    />
  );
}
