// src/lib/supabase/service.ts
// WARNING: The service-role client bypasses Row Level Security.
// Per Rules.md §1 & TechSpec §4:
// This module is strictly allowlisted and imported in ONLY two functional workflows:
//   1. Stripe Webhook Handler (/api/stripe/webhook)
//   2. Invitation Acceptance by token hash (/api/invitations/accept or accept-invite)
// Any other use is a defect and fails CI via scripts/check-service-imports.cjs.

import { createClient } from "@supabase/supabase-js";

export function createServiceClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceRoleKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured!");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
