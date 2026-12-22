import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/auth/tenant";
import { can } from "@/lib/auth/can";
import { capabilities } from "@/lib/billing/entitlements";
import { SettingsForm } from "@/components/settings/SettingsForm";

interface SettingsPageProps {
  params: Promise<{ slug: string }>;
}

export default async function SettingsPage({ params }: SettingsPageProps) {
  const { slug } = await params;
  const { workspace, role } = await requireTenant(slug);

  // Settings are admin+ only per PRD §6
  if (!can(role, "workspace.update")) {
    notFound();
  }

  const caps = capabilities(workspace.subscription_status);
  const isOwner = role === "owner";

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[var(--color-rule)]">
        <h1 className="font-serif text-2xl font-semibold text-[var(--color-ink)]">
          Settings
        </h1>
        <p className="text-xs text-[var(--color-ink-3)] mt-0.5">
          Manage workspace identity, appearance, and export options.
        </p>
      </div>

      <SettingsForm
        slug={slug}
        workspace={workspace}
        isOwner={isOwner}
        isReadOnly={!caps.canWrite}
      />
    </div>
  );
}
