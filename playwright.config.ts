import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// e2e runs against the production build (`next start`), on an Android phone viewport.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "retain-on-failure",
  },
  projects: [{ name: "android", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: "pnpm start --port 3100 --hostname 127.0.0.1",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: !process.env.CI,
  },
});
