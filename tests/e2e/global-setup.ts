import { existsSync } from "node:fs";

/**
 * Each run gets its own household creator, so runs never collide and no DB reset
 * is needed. Uses the LOCAL secret key, only here in test setup, never in the app.
 */
export default async function globalSetup() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key || !/127\.0\.0\.1|localhost/.test(url)) {
    throw new Error(
      "e2e tests need the local Supabase stack (pnpm db:start) and .env.local",
    );
  }
  const run = Date.now().toString(36);
  process.env.E2E_RUN = run;
  // one household creator per spec file that needs one
  const res = await fetch(`${url}/rest/v1/app_creators`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(
      [
        "anis",
        "shell",
        "meals",
        "spend",
        "bills",
        "money",
        "pay",
        "close",
        "home",
        "notif",
        "shop",
        "a11y",
      ].map((name) => ({
        email: `${name}.${run}@test.local`,
        note: "e2e",
      })),
    ),
  });
  if (!res.ok)
    throw new Error(
      `could not add e2e creator: ${res.status} ${await res.text()}`,
    );
}
