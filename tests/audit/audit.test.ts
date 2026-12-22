import { describe, it, expect } from "vitest";
import { describe as describeAudit, AuditEntry } from "@/lib/audit";

describe("Audit Sentence Generator (T5.6 / Design §9)", () => {
  it("formats user actions into proper sentences", () => {
    const entry: AuditEntry = {
      workspace_id: "ws-1",
      actor_name: "Nadia",
      action: "member.invite",
      target_id: "rafi@contractor.io",
      metadata: { role: "viewer" },
    };
    expect(describeAudit(entry)).toBe("Nadia invited rafi@contractor.io as a viewer");
  });

  it("formats role changes into clear sentences", () => {
    const entry: AuditEntry = {
      workspace_id: "ws-1",
      actor_name: "Nadia",
      action: "member.role.change",
      target_id: "user-sami",
      metadata: { target_name: "Sami", from: "member", to: "admin" },
    };
    expect(describeAudit(entry)).toBe("Nadia changed Sami's role from member to admin");
  });

  it("formats system billing events properly", () => {
    const entry: AuditEntry = {
      workspace_id: "ws-1",
      actor_kind: "system",
      action: "billing.subscription.created",
      metadata: { from: "Free", to: "Team" },
    };
    expect(describeAudit(entry)).toBe("Stripe recorded a subscription change: Free → Team");
  });
});
