import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/auth/tenant";
import { getLabVictimTarget } from "@/actions/lab";
import { LabRunner } from "@/components/lab/LabRunner";

interface LabPageProps {
  params: Promise<{ slug: string }>;
}

export default async function LabPage({ params }: LabPageProps) {
  // Triple environmental gating per TechSpec §12.1 & Rules.md §9
  const isLabEnabled = process.env.ENABLE_ISOLATION_LAB === "true";
  const isDev = process.env.NODE_ENV !== "production";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const isLocalhost =
    supabaseUrl.includes("127.0.0.1") || supabaseUrl.includes("localhost");

  if (!isLabEnabled || !isDev || !isLocalhost) {
    notFound();
  }

  const { slug } = await params;
  const { workspace, role } = await requireTenant(slug);
  const victimTarget = await getLabVictimTarget(slug);

  return (
    <LabRunner
      currentWorkspace={{
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        seal_hue: workspace.seal_hue,
        userRole: role,
      }}
      victimTarget={victimTarget}
    />
  );
}
