import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1, "Supabase anon key is required"),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, "Supabase service role key is required"),
  // mock (default): no Stripe account needed; stripe: Stripe TEST mode
  PAYMENT_PROVIDER: z.enum(["mock", "stripe"]).default("mock"),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_PUBLISHABLE_KEY: z.string().optional(),
  // Required in both modes: the mock provider signs its events with it, like Stripe does
  STRIPE_WEBHOOK_SECRET: z.string().min(1, "Stripe webhook secret is required"),
  STRIPE_PRICE_TEAM: z.string().optional(),
  STRIPE_PRICE_BUSINESS: z.string().optional(),
  APP_URL: z.string().url().default("http://localhost:3000"),
  ENABLE_ISOLATION_LAB: z
    .string()
    .optional()
    .transform((val) => val === "true" || val === "1"),
  PAST_DUE_GRACE_DAYS: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 7)),
});

export function validateConfig(rawEnv: Record<string, string | undefined> = process.env) {
  // 1. Check for leakage of service role key in any NEXT_PUBLIC_* env var
  for (const [key, value] of Object.entries(rawEnv)) {
    if (key.startsWith("NEXT_PUBLIC_") && value && value === rawEnv.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error(`CRITICAL SECURITY ERROR: SUPABASE_SERVICE_ROLE_KEY is leaked in ${key}!`);
    }
  }

  const parsed = envSchema.parse(rawEnv);

  // 2. Test mode only, in every environment: this project never processes real payments
  if (parsed.STRIPE_SECRET_KEY?.startsWith("sk_live_")) {
    throw new Error("SAFETY VIOLATION: Refusing to boot with a live Stripe key ('sk_live_...'). Test mode only.");
  }
  if (parsed.PAYMENT_PROVIDER === "stripe") {
    for (const k of ["STRIPE_SECRET_KEY", "STRIPE_PUBLISHABLE_KEY", "STRIPE_PRICE_TEAM", "STRIPE_PRICE_BUSINESS"] as const) {
      if (!parsed[k]) throw new Error(`${k} is required when PAYMENT_PROVIDER=stripe`);
    }
  }

  // 3. Refuse to boot if isolation lab is enabled in production
  if (parsed.ENABLE_ISOLATION_LAB && parsed.NODE_ENV === "production") {
    throw new Error(
      "SAFETY VIOLATION: ENABLE_ISOLATION_LAB cannot be enabled in production!"
    );
  }

  return parsed;
}

let _cachedEnv: z.infer<typeof envSchema> | null = null;

export function getEnv(): z.infer<typeof envSchema> {
  if (!_cachedEnv) {
    _cachedEnv = validateConfig();
  }
  return _cachedEnv;
}

export const env = new Proxy({} as z.infer<typeof envSchema>, {
  get(_target, prop) {
    return getEnv()[prop as keyof z.infer<typeof envSchema>];
  },
});
