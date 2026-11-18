import { expect, type Page, test } from "@playwright/test";
import { addDays, dayLabel, todayInDhaka } from "../../src/domain/dates";
import { householdOfTwo } from "./helpers";

const card = (page: Page, name: string) =>
  page.getByRole("listitem", { name, exact: true });
const value = (page: Page, name: string, noun: "meals" | "guests") =>
  card(page, name)
    .getByRole("group", { name: `${name}'s ${noun}` })
    .locator("output");

test.describe
  .serial("logging meals", () => {
    let page: Page;
    const today = todayInDhaka();

    test.beforeAll(async ({ browser }) => {
      ({ admin: page } = await householdOfTwo(
        browser,
        "meals",
        "Meal House",
        "Bina",
      ));
    });

    test("everyone starts as not recorded, which is not zero", async () => {
      await page
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "Meals" })
        .click();
      await expect(page.getByText("Today", { exact: true })).toBeVisible();
      for (const name of ["meals", "Bina"]) {
        await expect(
          card(page, name).getByText("Not recorded", { exact: true }),
        ).toBeVisible();
        await expect(value(page, name, "meals")).toHaveText("–");
      }
      await expect(
        page.getByText("0 meals this day · 2 not recorded yet"),
      ).toBeVisible();
    });

    test("tapping + records meals and guests, and they are saved", async () => {
      await page
        .getByRole("button", { name: "One more meal for meals" })
        .click();
      await page
        .getByRole("button", { name: "One more meal for meals" })
        .click();
      await page
        .getByRole("button", { name: "One more guest for meals" })
        .click();
      await expect(value(page, "meals", "meals")).toHaveText("2");
      await expect(value(page, "meals", "guests")).toHaveText("1");
      await expect(
        page.getByText("3 meals this day (1 guest) · 1 not recorded yet"),
      ).toBeVisible();
      await expect(card(page, "meals").getByText("Saved")).toBeVisible();

      await page.reload();
      await expect(value(page, "meals", "meals")).toHaveText("2");
      await expect(value(page, "meals", "guests")).toHaveText("1");
    });

    test("“No meals” records a real zero", async () => {
      await page.getByRole("button", { name: "No meals for Bina" }).click();
      await expect(value(page, "Bina", "meals")).toHaveText("0");
      await expect(card(page, "Bina").getByText("Saved")).toBeVisible();
      await page.reload();
      await expect(value(page, "Bina", "meals")).toHaveText("0");
      await expect(
        card(page, "Bina").getByText("Not recorded", { exact: true }),
      ).toHaveCount(0);
    });

    test("fast taps are saved once, with the final number", async () => {
      const plus = page.getByRole("button", { name: "One more meal for Bina" });
      for (let i = 0; i < 5; i++) await plus.click();
      await page
        .getByRole("button", { name: "One meal fewer for Bina" })
        .click();
      await expect(value(page, "Bina", "meals")).toHaveText("4");
      await expect(card(page, "Bina").getByText("Saved")).toBeVisible();
      await page.reload();
      await expect(value(page, "Bina", "meals")).toHaveText("4");
    });

    test("leaving the page right after a tap still saves it", async () => {
      await page
        .getByRole("button", { name: "One more guest for Bina" })
        .click();
      await page
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "Home" })
        .click();
      await expect(
        page.getByRole("heading", { name: "Home", level: 1 }),
      ).toBeVisible();
      await page.goto("/meals");
      await expect(value(page, "Bina", "guests")).toHaveText("1");
    });

    test("you can go back a day and fill it in, but not into the future", async () => {
      await expect(
        page.getByRole("link", { name: "Next day" }),
      ).toHaveAttribute("aria-disabled", "true");
      await page.getByRole("link", { name: "Previous day" }).click();
      await expect(
        page.getByText(dayLabel(addDays(today, -1)), { exact: true }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "One more meal for meals" })
        .click();
      await expect(card(page, "meals").getByText("Saved")).toBeVisible();

      await page.goto(`/meals?date=${addDays(today, 3)}`);
      await expect(page.getByText("Today", { exact: true })).toBeVisible();
    });

    test("the month view shows each day and who hasn't recorded", async () => {
      await page.goto("/meals");
      await page.getByRole("link", { name: "Month view" }).click();
      const calendar = page.getByRole("region", { name: "Calendar" });
      const n = Number(today.slice(8));
      await expect(
        calendar.getByRole("link", { name: `${n}: 8 meals` }),
      ).toBeVisible();
      // The household was created today, so earlier days aren't expected:
      // yesterday shows its meals with no "not recorded" warning.
      if (n > 1) {
        await expect(
          calendar.getByRole("link", { name: `${n - 1}: 1 meal` }),
        ).toBeVisible();
      }
      const totals = page.getByRole("region", { name: /totals$/ });
      await expect(totals.getByText("Bina")).toBeVisible();
    });

    test("clear takes a day back to not recorded", async () => {
      await page.goto("/meals");
      await card(page, "Bina").getByRole("button", { name: /Clear/ }).click();
      // "Saving…" until the server confirms, then "Not recorded"
      await expect(
        card(page, "Bina").getByText("Not recorded", { exact: true }),
      ).toBeVisible();
      await page.reload();
      await expect(
        card(page, "Bina").getByText("Not recorded", { exact: true }),
      ).toBeVisible();
    });
  });
