// src/lib/billing/plans.ts
// Plan limits and metadata (TechSpec §8.1)

export interface PlanConfig {
  key: "free" | "team" | "business";
  name: string;
  seats: number;
  projects: number; // 1_000_000 sentinel for unlimited
  storageMb: number;
  monthlyCents: number;
  priceIdEnvVar?: string;
}

export const PLANS: Record<"free" | "team" | "business", PlanConfig> = {
  free: {
    key: "free",
    name: "Free",
    seats: 3,
    projects: 2,
    storageMb: 100,
    monthlyCents: 0,
  },
  team: {
    key: "team",
    name: "Team",
    seats: 10,
    projects: 20,
    storageMb: 5_000,
    monthlyCents: 4900,
    priceIdEnvVar: "STRIPE_PRICE_TEAM",
  },
  business: {
    key: "business",
    name: "Business",
    seats: 50,
    projects: 1_000_000, // Sentinel integer per Schema §3.2
    storageMb: 50_000,
    monthlyCents: 19900,
    priceIdEnvVar: "STRIPE_PRICE_BUSINESS",
  },
} as const;

export function getPriceIdForPlan(planKey: "free" | "team" | "business"): string | null {
  if (planKey === "team") {
    return process.env.STRIPE_PRICE_TEAM || null;
  }
  if (planKey === "business") {
    return process.env.STRIPE_PRICE_BUSINESS || null;
  }
  return null;
}
