import { describe, it, expect } from "vitest";
import { capabilities, assertWritable, assertCanInvite } from "@/lib/billing/entitlements";

describe("Billing State -> Capabilities (TechSpec §10 / T7.3)", () => {
  it("active allows reads, writes, and invites with no banner", () => {
    const caps = capabilities("active");
    expect(caps.canRead).toBe(true);
    expect(caps.canWrite).toBe(true);
    expect(caps.canInvite).toBe(true);
    expect(caps.bannerType).toBe("none");
    expect(() => assertWritable({ subscription_status: "active" })).not.toThrow();
    expect(() => assertCanInvite({ subscription_status: "active" })).not.toThrow();
  });

  it("past_due allows writes but blocks invites and shows banner", () => {
    const caps = capabilities("past_due");
    expect(caps.canRead).toBe(true);
    expect(caps.canWrite).toBe(true);
    expect(caps.canInvite).toBe(false);
    expect(caps.bannerType).toBe("past_due");
    expect(() => assertWritable({ subscription_status: "past_due" })).not.toThrow();
    expect(() => assertCanInvite({ subscription_status: "past_due" })).toThrow(/INVITATIONS_SUSPENDED/);
  });

  it("unpaid enters read-only mode (blocks writes and invites, retains data)", () => {
    const caps = capabilities("unpaid");
    expect(caps.canRead).toBe(true);
    expect(caps.canWrite).toBe(false);
    expect(caps.canInvite).toBe(false);
    expect(caps.bannerType).toBe("read_only");
    expect(() => assertWritable({ subscription_status: "unpaid" })).toThrow(/WORKSPACE_READ_ONLY/);
  });

  it("canceled enters read-only mode with retention notice", () => {
    const caps = capabilities("canceled");
    expect(caps.canRead).toBe(true);
    expect(caps.canWrite).toBe(false);
    expect(caps.bannerType).toBe("canceled");
    expect(caps.bannerMessage).toContain("30 days");
    expect(() => assertWritable({ subscription_status: "canceled" })).toThrow(/WORKSPACE_READ_ONLY/);
  });
});
