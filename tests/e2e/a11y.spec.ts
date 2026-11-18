import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { householdOfTwo } from "./helpers";

// Every main screen, with real data in it, checked by axe-core (WCAG 2.1 A/AA)
// in light and in dark mode.
const SCREENS = [
  "/",
  "/meals",
  "/meals/month",
  "/expenses",
  "/expenses/new",
  "/expenses/bills",
  "/shopping",
  "/money",
  "/money/pay",
  "/money/payments",
  "/money/history",
  "/money/close",
  "/money/deposits",
  "/notifications",
  "/activity",
  "/house",
];

test.describe
  .serial("accessibility", () => {
    let page: Page;

    test.beforeAll(async ({ browser }) => {
      ({ admin: page } = await householdOfTwo(
        browser,
        "a11y",
        "Axe House",
        "Bina",
      ));
      // some real content on the screens
      await page.goto("/meals");
      await page
        .getByRole("button", { name: "One more meal for a11y" })
        .click();
      await page.getByRole("button", { name: "No meals for Bina" }).click();
      await page
        .getByRole("listitem", { name: "Bina" })
        .getByText("Saved")
        .waitFor();
      await page.goto("/expenses/new");
      await page.getByLabel("Amount (৳)").fill("500");
      await page.getByRole("button", { name: "Save expense" }).click();
      await page.waitForURL(/\/expenses\?m=/);
      await page.goto("/shopping");
      await page.getByLabel("Add something to buy").fill("Eggs");
      await page.getByRole("button", { name: "Add to the list" }).click();
      await page.getByRole("listitem", { name: "Eggs" }).waitFor();
    });

    for (const theme of ["light", "dark"] as const) {
      test(`${theme} mode: no accessibility violations on any screen`, async () => {
        test.setTimeout(180_000);
        await page.evaluate(
          (t) => localStorage.setItem("housemate-theme", t),
          theme,
        );
        const problems: string[] = [];
        for (const path of SCREENS) {
          await page.goto(path);
          await page.getByRole("heading", { level: 1 }).waitFor();
          const results = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
            .analyze();
          for (const v of results.violations) {
            problems.push(
              `${path}: ${v.id} (${v.impact}) ${v.help} → ${v.nodes
                .map((n) => n.target.join(" "))
                .slice(0, 3)
                .join(" | ")}`,
            );
          }
        }
        expect(problems).toEqual([]);
      });
    }
  });
