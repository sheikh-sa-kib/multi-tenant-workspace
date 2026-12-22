# Quarters — Institutional Multi-Tenant Workspace Platform

> A multi-tenant workspace platform built on Next.js 15, Supabase (PostgreSQL with Row-Level Security), and Stripe. Designed as separate physical premises with deterministic monogram seals, URL-derived tenancy, strict permission matrices, order-independent billing synchronization, and verified zero data leakage.

---

## Key Highlights & Architectural Guarantees

1. **Kernel-Level Tenant Isolation**:
   - Every tenant table has `FORCE ROW LEVEL SECURITY`.
   - Automated enumeration test guard verifies no table can be created without RLS.
   - 29 penetration attacks executed against live authenticated sessions prove 0 rows leaked across tenants.
2. **Strict Service-Role Allowlist**:
   - `SUPABASE_SERVICE_ROLE_KEY` is forbidden from general application code.
   - Enforced by AST static analysis script in CI (`npm run check:service-imports`).
   - Allowlisted for only two uses: Stripe webhook handler and invitation lookup by SHA-256 token hash.
3. **URL Slug Tenancy**:
   - URL `/w/[slug]` is the single source of truth for tenancy. No cookie state.
   - Non-members receive `404 Not Found`, never `403 Forbidden`.
4. **Order-Independent Billing Synchronization**:
   - Stripe events stored in an append-only idempotency ledger (`stripe_events`).
   - Subscriptions applied using `apply_subscription_if_newer` PostgreSQL stored procedure.
   - Tested across 20 events × 10 random permutations × 2 deliveries (400 event RPCs) with 100% state convergence.
5. **Institutional Design System**:
   - Typography: Source Serif 4 (titles, numbers, audit sentences) + Inter Tight (UI controls, labels).
   - 12 curated deterministic tenant seal hues.
   - 72px dark rail with engraved monogram plate.

---

## Architecture & Tech Stack

- **Framework**: Next.js 15 (App Router, React Server Components, Server Actions)
- **Database**: PostgreSQL 15 via Supabase
- **Security**: PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY`), `citext`, `private` schema definer functions
- **Billing**: Stripe Checkout, Customer Portal, Webhook idempotency ledger
- **Styling**: Tailwind CSS v4 + Vanilla CSS tokens
- **Testing**: Vitest (133 tests), Playwright ready, PostgreSQL integrity verifier

---

## Getting Started

### 1. Prerequisites
- Docker & Docker Compose (for local Supabase instance)
- Node.js 20+

### 2. Setup Local Supabase & Database
```bash
# Start local Supabase
npx supabase start

# The migrations run automatically. Real local credentials are in .env.local
```

### 3. Seed the Database
```bash
npm run seed
```
Seeds 5 auth users (`nadia@acme.test`, `sami@acme.test`, `rafi@contractor.io`, `ayesha@acme.test`, `attacker@evil.test`) across 4 workspaces with realistic projects, tasks, invoices, invitations, subscriptions, and audit events. All test account passwords are: `TestPassword123!`.

### 4. Run the Dev Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

---

## Verification & Test Commands

```bash
# Run all 133 unit and integration tests
npm test

# Run the 29 RLS attack scenarios against live Supabase client sessions
npm run test:rls

# Run the RBAC PRD §6 permission matrix tests
npm run test:permissions

# Run Stripe webhook order-independence replay tests
npm run test:webhooks

# Run the 9-point database integrity check script
npm run verify:integrity

# Verify service-role import allowlist
npm run check:service-imports

# Run Next.js production build
npm run build
```

---

## Documentation Index

- [PRD.md](docs/PRD.md) — Product requirements and permission matrix.
- [TechSpec.md](docs/TechSpec.md) — Technical specification, RLS policies, and webhook handlers.
- [Schema.md](docs/Schema.md) — Complete database schema, types, indexes, and triggers.
- [AppFlow.md](docs/AppFlow.md) — Route map, state ownership, and failure branches.
- [Design.md](docs/Design.md) — Institutional art direction, tokens, and 12 tenant seal hues.
- [PROOFS.md](docs/PROOFS.md) — Before/after leak proofs, 29 RLS attack register, and query plan benchmarks.
- [STRIPE_TESTING.md](docs/STRIPE_TESTING.md) — Instructions for testing Checkout, Webhooks, Portal, and CLI simulation.
- [TRADEOFFS.md](docs/TRADEOFFS.md) — Engineering decisions and trade-off analysis.
- [INTERVIEW.md](docs/INTERVIEW.md) — Architectural interview and technical defense.
- [Tracker.md](docs/Tracker.md) — Phase-by-phase implementation progress tracker.
