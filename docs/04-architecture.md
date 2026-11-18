# Housemate — Architecture

Status: **Phase 0 draft, awaiting review.**

## Shape

```
Android Chrome (installed PWA)
   │  HTTPS
   ▼
Next.js App Router on Vercel ── server components read via Supabase (user's session, RLS)
   │                           server actions validate with Zod, call domain + RPC
   ▼
Supabase: Postgres (+RLS, triggers, RPC functions), Auth, pg_cron
   │
   └─ scheduled job (daily, 09:00 Dhaka) → computes reminders → in-app rows + Web Push
```

No separate backend server. No queue, no Redis. Two hosted services, both with
free tiers that fit three people.

## Key decisions

1. **The accounting engine is pure TypeScript** (`src/domain/accounting/`): no
   I/O, no dates from the clock, no Supabase imports. Input: a plain
   `PeriodInputs` object. Output: a `PeriodStatement` or a list of typed
   errors. This is what makes it exhaustively unit-testable, and the same code
   powers the live "this month so far" view and the finalize snapshot.
   _Alternative rejected:_ computing in SQL. Faster, but much harder to test and
   explain.
2. **Writes go through server actions → Postgres functions.** The server action
   validates with Zod and checks business rules via the domain layer; the RPC
   does the multi-row write + activity log in one transaction. The database
   independently enforces what must never break (RLS, period locks, allocation
   sums, immutable confirmed payments).
3. **Finalize uses optimistic concurrency.** The preview carries the period
   `revision`; finalize fails cleanly if anything changed since.
4. **The user's own session everywhere.** Server code uses the cookie-based
   Supabase client so RLS applies. The service role exists only in the
   reminder job.
5. **No offline writes in the MVP, and no household data on the phone.** The
   hand-written service worker (`public/sw.js`) caches only the offline page,
   the icons and Next.js build files (`/_next/static/`, cache-first; their names
   change with their content). Pages are network-only and fall back to the
   offline page; data, server actions and Supabase calls are never touched.
   So nobody ever sees stale balances, and a shared or lost phone holds no
   records. Bump `VERSION` in `sw.js` to clear old caches. Offline meal logging
   with a sync queue is a candidate for later, once the basics are trusted.
   5b. **Meal taps are never lost.** Each change goes into an on-phone outbox
   (localStorage) at once, is sent half a second after the last tap through a
   plain `/api/meals` endpoint with `keepalive` (which survives the page
   closing; sent synchronously in `pagehide`), and is removed from the outbox
   when the server confirms. Anything left over is re-sent when the meal screen
   next opens. Saves set absolute numbers, so a re-send is harmless. The
   endpoint only accepts same-origin requests.
6. **Push is honest.** In-app notifications are rows in `notifications`,
   written by database triggers in the same transaction as the change (payment
   to confirm, payment decided, month review / closed, bill needs splitting)
   and by `run_daily_reminders()` (deposit due, yesterday's meals not recorded,
   bill due; at most once per person/subject/day). A row is `queued` for the
   phone when the person has a subscription and hasn't turned the type off.
   The sender (`src/modules/push`, service role, VAPID Web Push via `web-push`)
   runs right after any action that may notify (Next.js `after()`) and from the
   daily job (`/api/cron/daily`, Vercel Cron at 03:00 UTC = 09:00 Dhaka,
   `Authorization: Bearer $CRON_SECRET`). It records `accepted` (the push
   service took it) or `failed`, disables subscriptions the push service says
   are gone (404/410), and never claims a notification was seen.

## Source layout (planned)

```
src/
  app/                    routes: (auth), (app)/{home,meals,expenses,money,house}
  domain/
    money.ts              poisha type, parse/format ৳, safe-int guards
    allocate.ts           largest-remainder split
    accounting/           statement, meal pool, electricity, invariants, aging
    settlements.ts        transfer suggestions
    periods.ts            state machine + finalize checklist
  modules/<module>/       households, members, recurring-expenses, expenses,
                          meals, contributions, settlements, notifications,
                          activity-log — each: schema.ts (Zod), queries.ts,
                          actions.ts, components/
  lib/supabase/           server + browser clients, generated DB types
  components/ui/          shadcn/ui components
public/                   manifest icons, sw.js
supabase/migrations/      SQL migrations (schema, RLS, triggers, RPC)
supabase/tests/           pgTAP RLS + trigger tests
tests/e2e/                Playwright, Android-sized viewport
```

## Stack

Next.js (App Router, latest stable pinned in Phase 1), React, TypeScript
strict, Tailwind CSS, shadcn/ui, Zod, Supabase (Postgres, Auth, RLS,
pg_cron, Edge Function for push), Vitest, Playwright, pgTAP via the Supabase
CLI (local stack in Docker). Biome for lint/format, as in the other projects.
Service worker written by hand (small; avoids a plugin dependency).

## Testing

| Layer    | Tool                              | What                                                                                                                             |
| -------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Domain   | Vitest                            | every rule in the accounting model, incl. property tests that random splits always reconcile                                     |
| Database | pgTAP on local Supabase           | RLS isolation between two households, period lock trigger, allocation sum trigger, immutable confirmed payments, append-only log |
| App      | Playwright, Pixel-size viewport   | sign-in → household → log meals → add expense → confirm payment → finalize                                                       |
| PWA      | Lighthouse + a real Android phone | installable, opens offline to the shell                                                                                          |

## Operations and risks

- **Supabase free tier pauses a project after a week with no activity** and has
  no downloadable backups. Daily use avoids the pause; a weekly scheduled
  `pg_dump` (GitHub Action to a private repo, or a "download my data" export)
  covers backups.
- **Sign-in is Google only** in production (decided), so no email service is
  needed; disable the email provider in the hosted project. Locally the email
  provider stays on so automated tests can sign in test accounts. Either way
  the invite-only hook decides who may get an account.
  Supabase's built-in email sender is rate-limited and meant for testing, which
  rules out email links without one. Needs a Google Cloud OAuth client
  (free) set up in Phase 1.
- Vercel Hobby is for non-commercial use, which a private household app is.
