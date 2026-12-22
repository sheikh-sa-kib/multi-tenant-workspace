import Link from "next/link";
import { requireTenant } from "@/lib/auth/tenant";
import { createClient } from "@/lib/supabase/server";
import { describe } from "@/lib/audit";
import { FolderKanban, Users, CheckCircle2, ArrowUpRight } from "lucide-react";

export default async function WorkspaceOverviewPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const params = await props.params;
  const slug = params.slug;

  const { workspace } = await requireTenant(slug);
  const supabase = await createClient();

  // Load project count
  const { count: projectCount } = await supabase
    .from("projects")
    .select("*", { count: "exact", head: true })
    .eq("workspace_id", workspace.id)
    .is("archived_at", null);

  // Load task counts
  const { count: taskCount } = await supabase
    .from("tasks")
    .select("*", { count: "exact", head: true })
    .eq("workspace_id", workspace.id);

  // Load member count
  const { count: memberCount } = await supabase
    .from("memberships")
    .select("*", { count: "exact", head: true })
    .eq("workspace_id", workspace.id);

  // Load recent audit entries
  const { data: recentAudit } = await supabase
    .from("audit_log")
    .select("*")
    .eq("workspace_id", workspace.id)
    .order("occurred_at", { ascending: false })
    .limit(5);

  return (
    <div className="space-y-8">
      {/* Top Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-white border border-[#DFE3E8] p-6 rounded-sm">
          <div className="flex items-center justify-between text-[#6E7A85] text-xs font-medium mb-3">
            <span>Active Projects</span>
            <FolderKanban className="w-4 h-4" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-serif-institution font-bold text-3xl text-[#15181B] tabular-nums">
              {projectCount || 0}
            </span>
            <span className="text-xs text-[#6E7A85]">
              Limit: {workspace.project_limit > 1000 ? "Unlimited" : workspace.project_limit}
            </span>
          </div>
          <div className="mt-4 pt-3 border-t border-[#F1F3F5]">
            <Link
              href={`/w/${slug}/projects`}
              className="text-xs text-[#1B54D6] hover:underline inline-flex items-center"
            >
              View all projects &rarr;
            </Link>
          </div>
        </div>

        <div className="bg-white border border-[#DFE3E8] p-6 rounded-sm">
          <div className="flex items-center justify-between text-[#6E7A85] text-xs font-medium mb-3">
            <span>Premises Members</span>
            <Users className="w-4 h-4" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-serif-institution font-bold text-3xl text-[#15181B] tabular-nums">
              {memberCount || 1}
            </span>
            <span className="text-xs text-[#6E7A85]">
              Limit: {workspace.seat_limit} seats
            </span>
          </div>
          <div className="mt-4 pt-3 border-t border-[#F1F3F5]">
            <Link
              href={`/w/${slug}/members`}
              className="text-xs text-[#1B54D6] hover:underline inline-flex items-center"
            >
              Manage people &rarr;
            </Link>
          </div>
        </div>

        <div className="bg-white border border-[#DFE3E8] p-6 rounded-sm">
          <div className="flex items-center justify-between text-[#6E7A85] text-xs font-medium mb-3">
            <span>Total Tasks</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-serif-institution font-bold text-3xl text-[#15181B] tabular-nums">
              {taskCount || 0}
            </span>
            <span className="text-xs text-[#6E7A85]">across projects</span>
          </div>
          <div className="mt-4 pt-3 border-t border-[#F1F3F5]">
            <Link
              href={`/w/${slug}/projects`}
              className="text-xs text-[#1B54D6] hover:underline inline-flex items-center"
            >
              Browse task boards &rarr;
            </Link>
          </div>
        </div>
      </div>

      {/* Recent Activity Ledger */}
      <div className="bg-white border border-[#DFE3E8] rounded-sm p-6">
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#DFE3E8]">
          <h2 className="font-serif-institution font-semibold text-lg text-[#15181B]">
            Recent Premises Activity
          </h2>
          <Link
            href={`/w/${slug}/audit`}
            className="text-xs text-[#6E7A85] hover:text-[#15181B] inline-flex items-center"
          >
            Full audit ledger <ArrowUpRight className="w-3.5 h-3.5 ml-0.5" />
          </Link>
        </div>

        {recentAudit && recentAudit.length > 0 ? (
          <ul className="divide-y divide-[#F1F3F5]">
            {recentAudit.map((entry) => (
              <li key={entry.id} className="py-3 flex items-start justify-between text-xs">
                <span className="font-serif-institution text-[#15181B] text-sm leading-relaxed">
                  {describe(entry)}
                </span>
                <span className="text-[11px] text-[#6E7A85] whitespace-nowrap ml-4 tabular-nums">
                  {new Date(entry.occurred_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-[#6E7A85] py-4">No recent activity recorded.</p>
        )}
      </div>
    </div>
  );
}
