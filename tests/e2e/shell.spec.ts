import { expect, type Page, test } from "@playwright/test";
import { createHousehold } from "./helpers";

test.describe
  .serial("app shell and PWA", () => {
    let page: Page;

    test.beforeAll(async ({ browser }) => {
      page = await browser.newPage({ ...test.info().project.use });
      await createHousehold(page, "shell", "Shell House");
    });

    test("the five tabs are always at the bottom and mark where you are", async () => {
      const nav = page.getByRole("navigation", { name: "Main" });
      for (const [label, path, heading] of [
        ["Home", "/", "Home"],
        ["Meals", "/meals", "Meals"],
        ["Expenses", "/expenses", "Expenses"],
        ["Money", "/money", "Money"],
        ["House", "/house", "House"],
      ] as const) {
        await nav.getByRole("link", { name: label }).click();
        await expect(page).toHaveURL(
          new RegExp(`${path === "/" ? "/$" : `${path}$`}`),
        );
        await expect(
          page.getByRole("heading", { name: heading, level: 1 }),
        ).toBeVisible();
        await expect(nav.getByRole("link", { name: label })).toHaveAttribute(
          "aria-current",
          "page",
        );
        await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
      }

      // the nav sits at the bottom edge, and tabs are big enough to tap
      const viewport = page.viewportSize();
      const box = await nav.boundingBox();
      expect(box && viewport && Math.round(box.y + box.height)).toBe(
        viewport?.height,
      );
      const tab = await nav.getByRole("link", { name: "Meals" }).boundingBox();
      expect(tab?.height).toBeGreaterThanOrEqual(48);
    });

    test("the last thing on a page is not hidden behind the tabs", async () => {
      await page.goto("/house");
      const signOut = page.getByRole("button", { name: "Sign out" });
      await signOut.scrollIntoViewIfNeeded();
      const button = await signOut.boundingBox();
      const nav = await page
        .getByRole("navigation", { name: "Main" })
        .boundingBox();
      expect(button && nav && button.y + button.height).toBeLessThanOrEqual(
        nav?.y ?? 0,
      );
    });

    test("dark mode can be chosen and is remembered", async () => {
      await page.goto("/house");
      const html = page.locator("html");
      await page.getByText("Dark", { exact: true }).click();
      await expect(html).toHaveClass(/\bdark\b/);
      await page.reload();
      await expect(html).toHaveClass(/\bdark\b/);
      await page.getByText("Light", { exact: true }).click();
      await expect(html).not.toHaveClass(/\bdark\b/);
      await page.getByText("Phone setting", { exact: true }).click();
    });

    test("the app can be installed: manifest and icons are served", async ({
      request,
    }) => {
      const manifest = await (
        await request.get("/manifest.webmanifest")
      ).json();
      expect(manifest).toMatchObject({
        name: "Housemate",
        display: "standalone",
        start_url: "/",
      });
      for (const icon of manifest.icons as { src: string }[]) {
        const res = await request.get(icon.src);
        expect(res.status(), icon.src).toBe(200);
        expect(res.headers()["content-type"]).toBe("image/png");
      }
      const sw = await request.get("/sw.js");
      expect(sw.status()).toBe(200);
      expect(sw.headers()["cache-control"]).toContain("no-store");
    });

    test("offline, pages show the offline screen instead of stale numbers", async () => {
      await page.goto("/");
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      // first load after install isn't controlled yet; reload so it is
      await page.reload();
      await expect
        .poll(() =>
          page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
        )
        .toBe(true);

      await page.context().setOffline(true);
      await page.goto("/money").catch(() => {});
      await expect(
        page.getByRole("heading", { name: "You're offline" }),
      ).toBeVisible();
      // styled, not raw HTML: its CSS came from the cache
      const color = await page
        .getByRole("button", { name: "Try again" })
        .evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(color).not.toBe("rgba(0, 0, 0, 0)");

      await page.context().setOffline(false);
      await page.getByRole("button", { name: "Try again" }).click();
      await expect(
        page.getByRole("heading", { name: "Money", level: 1 }),
      ).toBeVisible();
    });

    test("the service worker never caches pages or data", async () => {
      const cached = await page.evaluate(async () => {
        const urls: string[] = [];
        for (const key of await caches.keys()) {
          for (const req of await (await caches.open(key)).keys())
            urls.push(new URL(req.url).pathname);
        }
        return urls;
      });
      const allowed = (path: string) =>
        path.startsWith("/_next/static/") ||
        path === "/offline" ||
        path.startsWith("/icons/");
      expect(cached.filter((p) => !allowed(p))).toEqual([]);
      expect(cached).toContain("/offline");
    });

    test("every response carries the basic security headers", async ({
      request,
    }) => {
      const res = await request.get("/sign-in");
      const h = res.headers();
      expect(h["x-content-type-options"]).toBe("nosniff");
      expect(h["x-frame-options"]).toBe("DENY");
      expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
      expect(h["permissions-policy"]).toContain("camera=()");
    });
  });
