# Housemate

A mobile-first PWA for a shared household's money: recurring bills, prepaid
electricity, groceries split by daily meal counts, deposits into a shared fund,
settlements, and monthly carry-forward of unpaid balances. Currency BDT,
timezone Asia/Dhaka.

<p align="center">
  <img src="docs/screenshots/home.webp" width="19%" alt="Home: what you owe so far this month, deposit status and what needs doing">
  <img src="docs/screenshots/money.webp" width="19%" alt="Money: every line of your share, from rent to meals at the month's cost per meal">
  <img src="docs/screenshots/meals.webp" width="19%" alt="Meals: today's meals and guests for each resident">
  <img src="docs/screenshots/month.webp" width="19%" alt="Meals by month: a calendar of the household's daily meal counts">
  <img src="docs/screenshots/money-dark.webp" width="19%" alt="Money in dark mode">
</p>
<p align="center"><sub>A fictional household on local demo data. The real instance is private.</sub></p>

## About

In a lot of shared flats, the household's money lives in a notebook and a
WhatsApp group: who ate how many meals, who paid the electricity, who owes whom.
It works until someone disputes a number. Housemate replaces that with numbers
everyone can see, check and trust.

What makes it work:

- **A real accounting model.** Every taka is an obligation, a payment or a
  settlement, and every month must balance to zero. The rules are written down
  in [docs/02-accounting-model.md](docs/02-accounting-model.md) before any code,
  with worked examples that double as unit tests.
- **Nothing is silently edited.** Mistakes are reversed, not overwritten: the
  original and its undo both stay visible, and every change is in the activity
  log.
- **Months close properly.** Review, finalize, carry unpaid balances forward,
  and reopen only the latest month.
- **Rules live in the database.** Row-level security keeps households apart,
  sign-up is invite-only through an auth hook, and money changes go through
  Postgres functions. All of it is covered by pgTAP tests.
- **Built for people who aren't technical.** Plain-language balances ("Bina
  owes ৳360"), quick meal logging, phone notifications, and an installable
  Android app.

Status: **MVP complete.** It works end to end: invite-only Google sign-in,
meals, expenses, bills, deposits and payments, live balances, month end,
notifications (in-app and phone) and the to-buy list. To run your own, see
[docs/08-deployment.md](docs/08-deployment.md).

## Stack

Next.js 16 · TypeScript · Supabase (PostgreSQL, Auth, row-level security) ·
pgTAP · Vitest · Playwright · Biome · PWA + Android TWA · Vercel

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
7. [How to use it](docs/07-how-to.md): a plain guide for residents
8. [Going live](docs/08-deployment.md): the deployment checklist

## License

Copyright © 2026 Sarwar Uddin

Housemate is free software: you can redistribute it and/or modify it under the
terms of the [GNU Affero General Public License](LICENSE) as published by the
Free Software Foundation, either version 3 of the License, or (at your option)
any later version. If you run a modified version on a server, the AGPL requires
you to offer its source code to the users who interact with it.
