import { describe, it, expect } from "vitest";
import { validateConfig } from "@/lib/config";

describe("Config Guard (T0.3)", () => {
  const baseValidEnv = {
    NODE_ENV: "development",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "ey_test_anon_key",
    SUPABASE_SERVICE_ROLE_KEY: "ey_test_service_key",
    STRIPE_SECRET_KEY: "sk_test_12345",
    STRIPE_PUBLISHABLE_KEY: "pk_test_12345",
    STRIPE_WEBHOOK_SECRET: "whsec_test_secret",
    STRIPE_PRICE_TEAM: "price_team",
    STRIPE_PRICE_BUSINESS: "price_biz",
    APP_URL: "http://localhost:3000",
    ENABLE_ISOLATION_LAB: "true",
  };

  it("boots cleanly with valid dev keys", () => {
    const config = validateConfig(baseValidEnv);
    expect(config.NODE_ENV).toBe("development");
    expect(config.ENABLE_ISOLATION_LAB).toBe(true);
  });

  it("refuses to boot with a sk_live_ key, in development AND production", () => {
    expect(() =>
      validateConfig({ ...baseValidEnv, NODE_ENV: "production", ENABLE_ISOLATION_LAB: "false", STRIPE_SECRET_KEY: "sk_live_x" })
    ).toThrow(/SAFETY VIOLATION.*sk_live_/);
  });

  it("mock mode boots without any Stripe account keys; stripe mode requires them", () => {
    const { STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY, STRIPE_PRICE_TEAM, STRIPE_PRICE_BUSINESS, ...noStripe } = baseValidEnv;
    void [STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY, STRIPE_PRICE_TEAM, STRIPE_PRICE_BUSINESS];
    expect(validateConfig(noStripe).PAYMENT_PROVIDER).toBe("mock");
    expect(() => validateConfig({ ...noStripe, PAYMENT_PROVIDER: "stripe" })).toThrow(/required when PAYMENT_PROVIDER=stripe/);
  });

  it("refuses to boot if STRIPE_SECRET_KEY starts with sk_live_ outside production", () => {
    expect(() =>
      validateConfig({
        ...baseValidEnv,
        STRIPE_SECRET_KEY: "sk_live_dangerous_real_key",
      })
    ).toThrow(/SAFETY VIOLATION.*sk_live_/);
  });

  it("refuses to boot if SUPABASE_SERVICE_ROLE_KEY is leaked into NEXT_PUBLIC_*", () => {
    expect(() =>
      validateConfig({
        ...baseValidEnv,
        NEXT_PUBLIC_ACCIDENTAL_KEY: "ey_test_service_key",
      })
    ).toThrow(/CRITICAL SECURITY ERROR/);
  });

  it("refuses to boot if ENABLE_ISOLATION_LAB is enabled in production", () => {
    expect(() =>
      validateConfig({
        ...baseValidEnv,
        NODE_ENV: "production",
        STRIPE_SECRET_KEY: "sk_test_in_prod",
        ENABLE_ISOLATION_LAB: "true",
      })
    ).toThrow(/ENABLE_ISOLATION_LAB cannot be enabled in production/);
  });
});
