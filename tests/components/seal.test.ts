import { describe, it, expect } from "vitest";
import { getMonogram, getTenantHue, TENANT_HUES } from "@/components/workspace/Seal";

describe("Seal Component (T4.1)", () => {
  it("generates deterministic 2-letter monograms", () => {
    expect(getMonogram("Acme Studio")).toBe("AS");
    expect(getMonogram("Globex Industries")).toBe("GI");
    expect(getMonogram("Hooli")).toBe("HO");
    expect(getMonogram("Initech")).toBe("IN");
    expect(getMonogram("")).toBe("Q");
    expect(getMonogram("Single")).toBe("SI");
    expect(getMonogram("Three Word Name")).toBe("TW");
  });

  it("has exactly 12 curated tenant hues", () => {
    expect(TENANT_HUES.length).toBe(12);
  });

  it("resolves hue cyclically and deterministically", () => {
    expect(getTenantHue(0).name).toBe("slate");
    expect(getTenantHue(6).name).toBe("indigo");
    expect(getTenantHue(11).name).toBe("graphite");
    expect(getTenantHue(12).name).toBe("slate");
    expect(getTenantHue(24).name).toBe("slate");
  });
});
