import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { createWorkspaceAction } from "@/actions/workspaces";

export default async function OnboardingPage(props: {
  searchParams?: Promise<{ error?: string }>;
}) {
  const searchParams = await props.searchParams;
  const error = searchParams?.error;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/sign-in");
  }

  // If user already has workspaces, let them choose or pick
  const { data: memberships } = await supabase
    .from("memberships")
    .select("workspace_id, workspaces(slug)")
    .eq("user_id", user.id);

  if (memberships && memberships.length > 0) {
    const slug = (memberships[0].workspaces as any)?.slug;
    if (slug) redirect(`/w/${slug}`);
  }

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-12 bg-[#FAFBFC]">
      <div className="w-full max-w-md bg-white border border-[#DFE3E8] p-8 rounded-md shadow-xs">
        <div className="flex items-center space-x-3 mb-6">
          <div className="w-8 h-8 rounded-sm bg-[#2F4858] flex items-center justify-center text-white font-serif-institution font-bold text-sm">
            Q
          </div>
          <span className="font-serif-institution font-bold text-xl tracking-tight text-[#15181B]">
            Quarters
          </span>
        </div>

        <h1 className="font-serif-institution font-semibold text-2xl text-[#15181B] mb-2">
          Establish Your Workspace
        </h1>
        <p className="text-sm text-[#6E7A85] mb-6">
          Every workspace is its own tenant with isolated data, memberships, and plan limits.
        </p>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border-l-4 border-[#A3261F] text-xs text-[#A3261F]">
            {error}
          </div>
        )}

        <form action={createWorkspaceAction} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#414B54] mb-1">
              Workspace Name
            </label>
            <input
              type="text"
              name="name"
              required
              placeholder="e.g. Apex Dynamics"
              className="w-full px-3 py-2 border border-[#DFE3E8] rounded-sm text-sm focus:outline-none focus:ring-2 focus:ring-[#1B54D6]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#414B54] mb-1">
              Workspace URL Slug
            </label>
            <div className="flex items-center">
              <span className="bg-[#F1F3F5] text-[#6E7A85] px-3 py-2 border border-r-0 border-[#DFE3E8] rounded-l-sm text-xs font-mono">
                quarters.test/w/
              </span>
              <input
                type="text"
                name="slug"
                placeholder="apex-dynamics"
                className="w-full px-3 py-2 border border-[#DFE3E8] rounded-r-sm text-sm focus:outline-none focus:ring-2 focus:ring-[#1B54D6] font-mono"
              />
            </div>
            <p className="text-[11px] text-[#6E7A85] mt-1">
              Leave blank to automatically derive from workspace name.
            </p>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 px-4 bg-[#15181B] hover:bg-[#2F4858] text-white text-sm font-medium rounded-sm transition-colors cursor-pointer mt-2"
          >
            Create Workspace & Continue
          </button>
        </form>
      </div>
    </div>
  );
}
