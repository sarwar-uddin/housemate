import { expect, type Page, test } from "@playwright/test";
import { householdOfTwo } from "./helpers";

async function deposit(page: Page, amount: string) {
  await page.goto("/money/pay");
  await page.getByLabel("Amount (৳)").fill(amount);
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(page).toHaveURL(/\/money\/payments$/);
}

test.describe
  .serial("notifications", () => {
    let manager: Page;
    let bina: Page;

    test.beforeAll(async ({ browser }) => {
      ({ admin: manager, other: bina } = await householdOfTwo(
        browser,
        "notif",
        "Bell House",
        "Bina",
      ));
    });

    test("the Manager's bell shows a deposit to confirm, and opening it goes there", async () => {
      await deposit(bina, "700");
      await manager.goto("/");
      const bell = manager.getByRole("link", {
        name: "Notifications, 1 unread",
      });
      await expect(bell).toBeVisible();
      await bell.click();
      await manager
        .getByRole("button", { name: /A deposit to confirm/ })
        .click();
      await expect(manager).toHaveURL(/\/money\/payments$/);
      await expect(
        manager.getByRole("link", { name: "Notifications", exact: true }),
      ).toBeVisible();
      await manager.getByRole("button", { name: "Confirm received" }).click();
    });

    test("Bina hears it was confirmed", async () => {
      await bina.goto("/notifications");
      await expect(
        bina.getByRole("button", { name: /Payment confirmed/ }),
      ).toContainText("৳700 from Bina into the fund (cash)");
      await bina.getByRole("button", { name: "Mark all as read" }).click();
      await expect(
        bina.getByRole("link", { name: "Notifications", exact: true }),
      ).toBeVisible();
    });

    test("turning a type off stops it", async () => {
      await bina.goto("/notifications");
      await bina
        .getByLabel("When your payment is confirmed or rejected")
        .uncheck();
      await expect(
        bina.getByLabel("When your payment is confirmed or rejected"),
      ).not.toBeChecked();
      // wait for the save to land before reloading
      await expect(bina.getByText("Turned off")).toBeVisible();
      await bina.reload();
      await expect(
        bina.getByLabel("When your payment is confirmed or rejected"),
      ).not.toBeChecked();

      await deposit(bina, "300");
      await manager.goto("/money/payments");
      await manager.getByRole("button", { name: "Confirm received" }).click();
      await expect(
        manager.getByRole("region", { name: "Waiting for you to confirm" }),
      ).toHaveCount(0);

      await bina.goto("/");
      await expect(
        bina.getByRole("link", { name: "Notifications", exact: true }),
      ).toBeVisible();
    });

    test("the daily job and the push sender only run with the secret", async ({
      request,
    }) => {
      expect((await request.get("/api/cron/daily")).status()).toBe(401);
      expect((await request.post("/api/push/dispatch")).status()).toBe(401);
      expect(
        (
          await request.get("/api/cron/daily", {
            headers: { authorization: "Bearer wrong" },
          })
        ).status(),
      ).toBe(401);
      const ok = await request.get("/api/cron/daily", {
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      });
      expect(ok.status()).toBe(200);
      expect(await ok.json()).toMatchObject({
        remindersCreated: expect.any(Number),
      });
    });

    test("phone notifications: an honest answer either way", async ({
      browser,
    }) => {
      const context = await browser.newContext({
        ...test.info().project.use,
        permissions: ["notifications"],
      });
      const page = await context.newPage();
      // reuse Bina's session cookies
      await context.addCookies(await bina.context().cookies());
      await page.goto("/notifications");
      const card = page.getByRole("region", {
        name: "Notifications on this phone",
      });
      await expect(card).toBeVisible();
      const turnOn = card.getByRole("button", {
        name: "Turn on for this phone",
      });
      if (await turnOn.isVisible()) {
        await turnOn.click();
        // a test browser may have no push service: then it must say so, not break
        await expect(
          card.getByText("On for this phone.").or(card.getByRole("alert")),
        ).toBeVisible({ timeout: 15_000 });
      }
      await context.close();
    });
  });
