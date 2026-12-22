import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/auth/tenant";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/auth/can";
import { describe as describeAudit } from "@/lib/audit";

interface AuditPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ action?: string }>;
}

export default async function AuditPage({ params, searchParams }: AuditPageProps) {
  const { slug } = await params;
  const { action: filterAction } = await searchParams;
  const { workspace, role } = await requireTenant(slug);

  // Admin+ only per PRD §6 and AppFlow §1
  if (!can(role, "audit.view")) {
    notFound();
  }

  const supabase = await createClient();

  let query = supabase
    .from("audit_log")
    .select(`
      id,
      workspace_id,
      actor_id,
      actor_kind,
      action,
      target_type,
      target_id,
      metadata,
      occurred_at,
      profiles:actor_id (
        full_name,
        email
      )
    `)
    .eq("workspace_id", workspace.id)
    .order("occurred_at", { ascending: false })
    .limit(150);

  if (filterAction) {
    query = query.eq("action", filterAction);
  }

  const { data: rawLogs } = await query;

  // Group logs by day
  const groupedLogs: Record<string, any[]> = {};
  const todayStr = new Date().toDateString();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayStr = yesterdayDate.toDateString();

  for (const log of rawLogs || []) {
    const logDate = new Date(log.occurred_at);
    const dateStr = logDate.toDateString();

    let groupLabel = dateStr;
    if (dateStr === todayStr) {
      groupLabel = "Today";
    } else if (dateStr === yesterdayStr) {
      groupLabel = "Yesterday";
    } else {
      groupLabel = logDate.toLocaleDateString("en-US", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    }

    if (!groupedLogs[groupLabel]) {
      groupedLogs[groupLabel] = [];
    }
    groupedLogs[groupLabel].push(log);
  }

  const availableActions = [
    "workspace.update",
    "workspace.ownership.transfer",
    "member.invite",
    "member.join",
    "member.role.change",
    "member.remove",
    "project.create",
    "project.delete",
    "task.create",
    "task.delete",
    "billing.subscription.updated",
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-4 border-b border-[var(--color-rule)]">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[var(--color-ink)]">
            Audit Log
          </h1>
          <p className="text-xs text-[var(--color-ink-3)] mt-0.5">
            Immutable chronological record of events across this workspace.
          </p>
        </div>

        {/* Action Filter */}
        <div className="flex items-center gap-2">
          <form method="GET" className="flex items-center gap-2">
            <select
              name="action"
              defaultValue={filterAction || ""}
              className="px-2.5 py-1.5 text-xs bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-sm)] text-[var(--color-ink)] focus:outline-none cursor-pointer"
            >
              <option value="">All actions</option>
              {availableActions.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="py-1.5 px-3 bg-[var(--color-floor-2)] border border-[var(--color-rule)] text-[var(--color-ink)] text-xs font-medium rounded-[var(--radius-sm)] hover:bg-[var(--color-rule)] cursor-pointer"
            >
              Filter
            </button>
          </form>
        </div>
      </div>

      {/* Log Groups */}
      {Object.keys(groupedLogs).length === 0 ? (
        <div className="p-12 text-center text-xs text-[var(--color-ink-3)] bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)]">
          No audit entries recorded matching this criteria.
        </div>
      ) : (
        <div className="space-y-8">
          {Object.entries(groupedLogs).map(([dateLabel, entries]) => (
            <div key={dateLabel} className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-3)] px-1">
                {dateLabel}
              </h2>

              <div className="bg-[var(--color-wall)] border border-[var(--color-rule)] rounded-[var(--radius-md)] divide-y divide-[var(--color-rule)] shadow-2xs">
                {entries.map((entry) => {
                  const isSystem = entry.actor_kind === "system";
                  const actorName =
                    (entry.profiles as any)?.full_name ||
                    (entry.profiles as any)?.email ||
                    (entry.metadata as any)?.actor_name ||
                    "Someone";

                  const initials = actorName
                    .split(" ")
                    .map((w: string) => w[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase();

                  const timeStr = new Date(entry.occurred_at).toLocaleTimeString(
                    "en-US",
                    { hour: "2-digit", minute: "2-digit", hour12: false }
                  );

                  const sentence = describeAudit({
                    ...entry,
                    actor_name: actorName,
                  });

                  return (
                    <div
                      key={entry.id}
                      className="py-3 px-4 flex items-center gap-4 hover:bg-[var(--color-floor)]/50 transition-colors"
                    >
                      {/* Time */}
                      <span className="font-mono text-xs text-[var(--color-ink-3)] w-12 shrink-0">
                        {timeStr}
                      </span>

                      {/* Actor Badge */}
                      <div className="w-5 h-5 shrink-0 flex items-center justify-center">
                        {isSystem ? (
                          <div
                            className="w-2.5 h-2.5 bg-[var(--color-ink-3)] rounded-[1px]"
                            title="System Action"
                          />
                        ) : (
                          <div className="w-5 h-5 rounded-[var(--radius-sm)] bg-[var(--color-floor-2)] border border-[var(--color-rule)] text-[10px] font-semibold text-[var(--color-ink-2)] flex items-center justify-center font-serif">
                            {initials}
                          </div>
                        )}
                      </div>

                      {/* Audit Sentence in Source Serif 4 */}
                      <p className="font-serif text-sm text-[var(--color-ink)] leading-normal flex-1">
                        {sentence}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
