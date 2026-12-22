// src/lib/audit.ts
// Audit logging service and human-readable sentence generator (Design §9)

export interface AuditEntry {
  id?: number | string;
  workspace_id: string;
  actor_id?: string | null;
  actor_kind?: "user" | "system";
  actor_name?: string;
  action: string;
  target_type?: string | null;
  target_id?: string | null;
  metadata?: Record<string, any>;
  occurred_at?: string;
}

export function describe(entry: AuditEntry): string {
  const actor =
    entry.actor_kind === "system"
      ? "Stripe"
      : entry.actor_name || (entry.metadata?.actor_name as string) || "Someone";

  const target = entry.target_id || "a resource";
  const meta = entry.metadata || {};

  switch (entry.action) {
    case "workspace.create":
      return `${actor} created workspace "${meta.name || target}"`;

    case "workspace.update":
      return `${actor} updated workspace settings`;

    case "workspace.delete":
      return `${actor} deleted the workspace`;

    case "workspace.ownership.transfer":
      return `${actor} transferred ownership to ${meta.target_name || target}`;

    case "member.invite":
      return `${actor} invited ${target} as a ${meta.role || "member"}`;

    case "member.join":
      return `${actor} joined the workspace as a ${meta.role || "member"}`;

    case "member.role.change":
      return `${actor} changed ${meta.target_name || target}'s role from ${meta.from || "member"} to ${meta.to || "admin"}`;

    case "member.remove":
      return `${actor} removed ${meta.target_name || target} from the workspace`;

    case "member.leave":
      return `${actor} left the workspace`;

    case "project.create":
      return `${actor} created project "${meta.name || target}"`;

    case "project.edit":
      return `${actor} updated project "${meta.name || target}"`;

    case "project.archive":
      return `${actor} archived project "${meta.name || target}"`;

    case "project.delete":
      return `${actor} deleted project "${meta.name || target}"`;

    case "task.create":
      return `${actor} created task "${meta.title || target}"`;

    case "task.edit":
      return `${actor} updated task "${meta.title || target}"`;

    case "task.delete":
      return `${actor} deleted task "${meta.title || target}"`;

    case "billing.subscription.created": {
      const from = meta.from ? `${meta.from} → ` : "";
      const to = meta.to || meta.plan || "active plan";
      return `Stripe recorded a subscription change: ${from}${to}`;
    }

    case "billing.subscription.updated":
      return `Stripe updated subscription status to ${meta.status || "active"}`;

    case "billing.subscription.canceled":
      return `Stripe recorded subscription cancellation`;

    case "billing.payment_failed": {
      const amt = meta.amount ? `$${(meta.amount / 100).toFixed(2)}` : "payment";
      return `Stripe recorded a failed payment of ${amt}`;
    }

    case "billing.invoice_paid": {
      const amt = meta.amount ? `$${(meta.amount / 100).toFixed(2)}` : "invoice";
      return `Stripe recorded payment of ${amt}`;
    }

    default:
      return `${actor} performed ${entry.action} on ${entry.target_type || "item"} (${target})`;
  }
}
