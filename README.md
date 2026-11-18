# Housemate

A private, mobile-first PWA for a shared household: recurring bills, prepaid
electricity, groceries split by daily meal counts, contributions, settlements
and monthly carry-forward of unpaid balances. Currency BDT, timezone
Asia/Dhaka.

Status: **Phase 1 (foundation) done.** Setup; schema, security and invite-only
sign-up; sign-in, household creation and invitations; app shell (five tabs,
light/dark) and installable PWA. Next: the accounting engine.

## Develop

Needs Node 24+, pnpm, Docker.

```sh
pnpm install
pnpm db:start            # local Supabase in Docker (first run downloads images)
cp .env.example .env.local   # fill keys from `pnpm supabase status`
pnpm dev                 # http://localhost:3000
```

Try it: create an account as `creator@test.local` (allowed by `supabase/seed.sql`),
set up a household, invite another `@test.local` address, then sign up as that
address in a private window. Email + password sign-in only exists while
`NEXT_PUBLIC_AUTH_TEST_PASSWORD=true`; production uses Google.

| Command                          | What it does                                               |
| -------------------------------- | ---------------------------------------------------------- |
| `pnpm check`                     | Everything below, in order. Must pass before every commit. |
| `pnpm lint` / `pnpm format`      | Biome lint + format check / fix                            |
| `pnpm typecheck`                 | TypeScript strict, no emit                                 |
| `pnpm test`                      | Vitest unit tests (accounting engine lives here)           |
| `pnpm build`                     | Production build                                           |
| `pnpm e2e`                       | Playwright on the production build, Pixel 7 viewport       |
| `pnpm icons`                     | Re-render the app icons from `scripts/icon.svg`            |
| `pnpm db:reset` / `pnpm db:test` | Rebuild local DB from migrations / run pgTAP tests         |

## Docs

1. [Product requirements](docs/01-product-requirements.md)
2. [Accounting model](docs/02-accounting-model.md): the rules the money code must follow
3. [Database schema](docs/03-database-schema.md)
4. [Architecture](docs/04-architecture.md)
5. [Roadmap](docs/05-roadmap.md)
6. [Open questions](docs/06-open-questions.md): decisions made and defaults in force
