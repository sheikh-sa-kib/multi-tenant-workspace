import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Seal } from "@/components/workspace/Seal";
import { Plus } from "lucide-react";

export default async function WorkspacePickerPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/sign-in");
  }

  const { data: memberships } = await supabase
    .from("memberships")
    .select(
      "id, role, workspaces!inner(id, name, slug, seal_hue, plan, seat_limit, subscription_status)"
    )
    .eq("user_id", user.id);

  if (!memberships || memberships.length === 0) {
    redirect("/onboarding");
  }

  // Redirect if user belongs to exactly one workspace
  if (memberships.length === 1) {
    const singleSlug = (memberships[0].workspaces as any)?.slug;
    if (singleSlug) redirect(`/w/${singleSlug}`);
  }

  return (
    <div className="min-h-screen bg-[#FAFBFC] flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-lg bg-white border border-[#DFE3E8] p-8 rounded-md shadow-xs">
        <div className="flex items-center justify-between pb-6 mb-6 border-b border-[#DFE3E8]">
          <div>
            <h1 className="font-serif-institution font-semibold text-2xl text-[#15181B]">
              Your Workspaces
            </h1>
            <p className="text-sm text-[#6E7A85] mt-1">
              Select a tenant premises to enter.
            </p>
          </div>
          <Link
            href="/onboarding"
            className="inline-flex items-center text-xs font-medium px-3 py-1.5 bg-[#F1F3F5] hover:bg-[#DFE3E8] text-[#15181B] rounded-sm transition-colors"
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            New Workspace
          </Link>
        </div>

        <div className="divide-y divide-[#DFE3E8]">
          {memberships.map((m) => {
            const ws = m.workspaces as any;
            return (
              <Link
                key={m.id}
                href={`/w/${ws.slug}`}
                className="flex items-center justify-between py-4 px-2 hover:bg-[#FAFBFC] rounded-sm transition-colors group"
              >
                <div className="flex items-center space-x-4">
                  <Seal name={ws.name} hue={ws.seal_hue} size={48} />
                  <div>
                    <h2 className="font-serif-institution font-semibold text-base text-[#15181B] group-hover:text-[#1B54D6] transition-colors">
                      {ws.name}
                    </h2>
                    <span className="text-xs text-[#6E7A85] font-mono">
                      /w/{ws.slug}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="inline-block px-2 py-0.5 text-xs font-medium bg-[#F1F3F5] text-[#414B54] rounded-sm capitalize">
                    {m.role}
                  </span>
                  <div className="text-[11px] text-[#6E7A85] mt-1 capitalize">
                    {ws.plan} Plan
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
