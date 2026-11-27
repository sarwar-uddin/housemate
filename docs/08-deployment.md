# Housemate — going live (checklist)

Status: **everything up to here is built and tested locally.** These steps need
accounts in your name and choices only you can make, so they're done together.

## What you'll need

| Thing                                                        | Why                                          | Cost                         |
| ------------------------------------------------------------ | -------------------------------------------- | ---------------------------- |
| A **GitHub repo** (your fork)                                | the code                                     | free                         |
| A **Supabase** project (region: Singapore, closest to Dhaka) | database, logins                             | free tier                    |
| A **Vercel** account                                         | runs the app, and the daily 9:00 job         | Hobby (free, non-commercial) |
| A **Google Cloud** OAuth client                              | "Continue with Google"                       | free                         |
| Your **Gmail address**                                       | the first household creator (`app_creators`) | —                            |

## Steps

1. **GitHub**: fork or clone this repo. Instance-specific production settings
   (project ref, site URL, Google client ID) never go in git: copy
   `supabase/production.example.toml` to `supabase/production.toml` (untracked)
   and fill it in. Use `pnpm supabase:prod config diff` / `config push` to
   compare or apply them; it merges that file into the base config.
2. **Supabase**
   1. Create the project; note the project ref, URL, publishable key, secret key
      and the database password.
   2. `pnpm supabase link --project-ref <ref>` then `pnpm supabase db push`
      (applies every migration in `supabase/migrations/`).
   3. Authentication → **Hooks** → _Before user created_ → Postgres function
      `private.hook_before_user_created` (this is the invite-only gate).
   4. Authentication → Providers: **turn Email off**, turn **Google on** (client
      ID/secret from step 3).
   5. Authentication → URL configuration: Site URL `https://<your-domain>`;
      redirect URL `https://<your-domain>/auth/callback`.
   6. SQL editor: `insert into public.app_creators (email) values ('<your gmail>');`
3. **Google Cloud**: OAuth consent screen (External; add the residents' Gmail
   addresses as test users, or publish it); create an OAuth client of type _Web
   application_ with redirect URI
   `https://<project-ref>.supabase.co/auth/v1/callback`.
4. **Vercel**: import the repo. Environment variables:

   | Name                                                | Value                                                                                         |
   | --------------------------------------------------- | --------------------------------------------------------------------------------------------- |
   | `NEXT_PUBLIC_SUPABASE_URL`                          | from Supabase                                                                                 |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`              | from Supabase                                                                                 |
   | `SUPABASE_SECRET_KEY`                               | from Supabase (server only)                                                                   |
   | `NEXT_PUBLIC_AUTH_GOOGLE`                           | `true`                                                                                        |
   | `NEXT_PUBLIC_AUTH_TEST_PASSWORD`                    | `false`                                                                                       |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | **new** keys for production: `node -e "console.log(require('web-push').generateVAPIDKeys())"` |
   | `VAPID_SUBJECT`                                     | `https://<your-domain>`                                                                       |
   | `CRON_SECRET`                                       | a long random string                                                                          |

   The daily job is in `vercel.json` (03:00 UTC = 09:00 Dhaka).
5. **On your Android phone**: open the site in Chrome → Continue with Google →
   create the household → House → invite each resident's Gmail → install to the
   home screen → turn on phone notifications → **Send a test**.
6. **Backups**: Supabase's free tier has no downloadable backups. Set up a weekly
   `pg_dump` (a scheduled GitHub Action writing to a private repo or storage),
   using the database connection string as a GitHub secret.
7. **First month in parallel**: keep your current notebook/WhatsApp method for
   one month, close the month in Housemate, and compare. Use **starting
   balances** (admin) if anyone owes money from before.

## Things to know

- Supabase pauses a free project after 7 days with no activity. Daily use (and
  the daily job) keeps it awake.
- Performance (Lighthouse, mid-range phone, slow 4G): first content in 1.0 s,
  largest content in 2.0 s, no layout shift; accessibility 100, best practices
  100. Main-thread JavaScript at start-up is the thing to improve later.
