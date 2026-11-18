# Housemate — Implementation roadmap

Status: **Phase 0 draft, awaiting review.** Work goes one slice at a time; each
slice ends tested and reviewed before the next starts. "Done" means it works on
a phone against the real database, not that a screen exists.

## Phase 0 — Discovery and planning ✓

Docs in this folder. Done 2026-11-18.

## Phase 1 — Foundation ← _we are here_

1. ✓ **Scaffold**: Next.js + TS strict + Tailwind + shadcn/ui + Biome + Vitest +
   Playwright; local Supabase in Docker; CI script `pnpm check`.
2. ✓ **Schema and RLS** (2026-11-18, 125 pgTAP tests, invite-only sign-up): all migrations from the schema doc, triggers (period
   lock, allocation sums, append-only log, immutable confirmed payments),
   pgTAP isolation tests with two households.
3. ✓ **Auth + household** (2026-11-19; test accounts locally, Google once its OAuth client exists): sign-in, create household, resident profiles,
   invite links, claim profile, roles.
4. ✓ **App shell + PWA** (2026-11-19): bottom nav, theme, manifest, service worker, install
   prompt, offline screen.

## Phase 2 — Accounting core ← _next_

5. ✓ **Domain engine first** (2026-11-19, 128 unit tests incl. 7 000 randomised cases; mutation-checked): `money`, `allocate`, meal pool, electricity,
   statement, invariants — fully unit-tested, including the worked example,
   before any UI uses it.
6. ✓ **Meals** (2026-11-19): counter screen, calendar, missing-day states, logged edits.
7. ✓ **Expenses** (2026-11-19; rent and other recurring bills come in slice 8): groceries/other with split methods; electricity recharges.
8. ✓ **Recurring bills** (2026-11-19): rules with history, monthly instances, actual amount,
   needs-allocation flag.
9. ✓ **Live month view** (2026-11-19): provisional statement from the engine, with the
   per-line explanation.

## Phase 3 — Payments and settlements ✓

10. ✓ **Deposits + payments** (2026-11-19): manager sets monthly deposit targets; contributions, settlements, payouts; confirm/reject;
    reversals.
11. ✓ **Ledger + settlement suggestions + aging** (2026-11-19).
12. ✓ **Month-end** (2026-11-19): review checklist, finalize (transactional snapshot),
    carry-forward, reopen.

## Phase 4 — Dashboard and notifications ← _we are here_

13. ✓ **Dashboard** and **activity log** screens (2026-11-19).
14. ✓ **In-app notifications** + preferences (2026-11-19).
15. ✓ **Web Push** (2026-11-19): VAPID keys, subscriptions, daily reminder job, honest status.
    15b. ✓ **To-buy list** (2026-11-19): items, assign, reminders, mark bought → expense.

## Phase 5 — Quality and deployment ← _we are here_

16. ✓ Full e2e run on mobile viewport, accessibility pass (axe, every screen, light + dark), Lighthouse, security headers, resident guide (2026-11-19).
17. Deploy (Vercel + Supabase), backups, a short how-to for residents.
18. **Parallel month**: run one real month alongside the current method and
    compare before relying on it.
