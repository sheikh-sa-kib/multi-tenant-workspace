import { NextRequest, NextResponse } from "next/server";
import { requireTenant } from "@/lib/auth/tenant";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/auth/can";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const { workspace, role } = await requireTenant(slug);

    // Any member who can view workspace can export data per AppFlow §8
    if (!can(role, "workspace.view")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const supabase = await createClient();

    // Fetch members
    const { data: members } = await supabase
      .from("memberships")
      .select(`
        role,
        created_at,
        profiles:user_id (
          full_name,
          email
        )
      `)
      .eq("workspace_id", workspace.id);

    // Fetch projects and tasks
    const { data: projects } = await supabase
      .from("projects")
      .select(`
        id,
        name,
        description,
        created_at,
        tasks (
          id,
          title,
          status,
          created_at
        )
      `)
      .eq("workspace_id", workspace.id)
      .is("archived_at", null);

    // Fetch audit log
    const { data: auditLogs } = await supabase
      .from("audit_log")
      .select("action, actor_kind, target_type, metadata, occurred_at")
      .eq("workspace_id", workspace.id)
      .order("occurred_at", { ascending: false })
      .limit(500);

    const exportData = {
      exported_at: new Date().toISOString(),
      workspace: {
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        plan: workspace.plan,
        subscription_status: workspace.subscription_status,
      },
      members: (members || []).map((m: any) => ({
        name: m.profiles?.full_name || "",
        email: m.profiles?.email || "",
        role: m.role,
        joined_at: m.created_at,
      })),
      projects: (projects || []).map((p: any) => ({
        name: p.name,
        description: p.description,
        created_at: p.created_at,
        tasks: (p.tasks || []).map((t: any) => ({
          title: t.title,
          status: t.status,
          created_at: t.created_at,
        })),
      })),
      audit_log: auditLogs || [],
    };

    const jsonStr = JSON.stringify(exportData, null, 2);
    const filename = `${slug}-quarters-export-${new Date().toISOString().slice(0, 10)}.json`;

    return new NextResponse(jsonStr, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to export data" },
      { status: 500 }
    );
  }
}
