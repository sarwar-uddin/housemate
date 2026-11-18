import { expect, type Page, test } from "@playwright/test";
import { householdOfTwo } from "./helpers";

async function addExpense(page: Page, steps: (page: Page) => Promise<void>) {
  await page.goto("/expenses/new");
  await steps(page);
  await page.getByRole("button", { name: "Save expense" }).click();
  await expect(page).toHaveURL(/\/expenses\?m=/);
}

test.describe
  .serial("expenses", () => {
    let admin: Page;
    let bina: Page;

    test.beforeAll(async ({ browser }) => {
      ({ admin, other: bina } = await householdOfTwo(
        browser,
        "spend",
        "Spend House",
        "Bina",
      ));
    });

    test("an empty month", async () => {
      await admin
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "Expenses" })
        .click();
      await expect(
        admin.getByText("Nothing recorded for this month yet."),
      ).toBeVisible();
      await expect(
        admin.getByRole("region", { name: "Month total" }),
      ).toContainText("৳0");
    });

    test("groceries paid from the fund go into the meal pool", async () => {
      await addExpense(admin, async (p) => {
        await p.getByLabel("Amount (৳)").fill("850");
        await p.getByText("The fund", { exact: false }).click();
      });
      const row = admin.getByRole("link", { name: /Groceries/ });
      await expect(row).toContainText("৳850");
      await expect(row).toContainText("Paid from the fund · Shared by meals");
    });

    test("an electricity recharge paid by a resident, with its token", async () => {
      await addExpense(admin, async (p) => {
        await p.getByText("Electricity", { exact: true }).click();
        await p.getByLabel("Amount (৳)").fill("1,000");
        await p.getByText("Bina", { exact: true }).click();
        await p
          .getByLabel("Token or transaction number (optional)")
          .fill("TKN-778899");
      });
      await expect(
        admin.getByRole("link", { name: /Electricity recharge/ }),
      ).toContainText("Paid by Bina");
      await expect(
        admin.getByRole("region", { name: "Month total" }),
      ).toContainText("৳1,850");
    });

    test("something else, split equally: the preview shows each share", async () => {
      await admin.goto("/expenses/new");
      await admin.getByText("Something else", { exact: true }).click();
      await admin.getByLabel("Amount (৳)").fill("100.01");
      await admin.getByLabel("What was it?").fill("Dish soap");
      const shares = admin.getByRole("region", { name: "Shares" });
      await expect(shares).toContainText("৳50.01");
      await expect(shares).toContainText("৳50");
      await admin.getByRole("button", { name: "Save expense" }).click();
      await expect(
        admin.getByRole("link", { name: /Dish soap/ }),
      ).toContainText("Split equally");
    });

    test("percentages that don't add up are caught before saving", async () => {
      await admin.goto("/expenses/new");
      await admin.getByText("Something else", { exact: true }).click();
      await admin.getByLabel("Amount (৳)").fill("1000");
      await admin.getByLabel("What was it?").fill("Plumber");
      await admin.getByText("By percentage").click();
      await admin.getByLabel("spend's share").fill("70");
      await admin.getByLabel("Bina's share").fill("20");
      await expect(admin.getByRole("region", { name: "Shares" })).toContainText(
        "Percentages must add up to exactly 100% (they add up to 90.00%)",
      );
      await admin.getByRole("button", { name: "Save expense" }).click();
      await expect(admin.getByRole("main").getByRole("alert")).toContainText(
        "Percentages must add up",
      );

      await admin.getByLabel("Bina's share").fill("30");
      await expect(admin.getByRole("region", { name: "Shares" })).toContainText(
        "৳300",
      );
      await admin.getByRole("button", { name: "Save expense" }).click();
      await expect(admin.getByRole("link", { name: /Plumber/ })).toContainText(
        "Split by percentage",
      );
    });

    test("an impossible amount is pointed out as you type", async () => {
      await admin.goto("/expenses/new");
      await admin.getByLabel("Amount (৳)").fill("12.345");
      await expect(admin.getByRole("main").getByRole("alert")).toHaveText(
        "Use at most 2 digits after the decimal point.",
      );
    });

    test("editing keeps a history of what changed", async () => {
      await admin.goto("/expenses");
      await admin.getByRole("link", { name: /Plumber/ }).click();
      await expect(
        admin.getByRole("region", { name: "Split by percentage" }),
      ).toContainText("70%");
      await admin.getByRole("link", { name: "Edit" }).click();
      await admin.getByLabel("Amount (৳)").fill("1200");
      await admin.getByRole("button", { name: "Save changes" }).click();
      await expect(admin.getByText("৳1,200", { exact: true })).toBeVisible();
      const history = admin.getByRole("region", { name: "History" });
      await expect(history).toContainText("spend added ৳1,000 for Plumber");
      await expect(history).toContainText(
        "spend edited “Plumber”: ৳1,000 → ৳1,200",
      );
      // the previous page (the edit form) stays mounted but hidden, so look only at what is visible
      await expect(
        admin.getByText("৳840").filter({ visible: true }),
      ).toBeVisible(); // 70% of 1 200
    });

    test("another member can see it but not change it", async () => {
      const url = admin.url();
      await bina.goto(url);
      await expect(
        bina.getByRole("heading", { name: "Plumber" }),
      ).toBeVisible();
      await expect(bina.getByRole("link", { name: "Edit" })).toHaveCount(0);
      await expect(
        bina.getByRole("button", { name: "Void this expense" }),
      ).toHaveCount(0);
    });

    test("voiding needs a reason, keeps the record, and stops it counting", async () => {
      await admin.getByRole("button", { name: "Void this expense" }).click();
      await admin.getByLabel("Why?").fill("Plumber was paid by the landlord");
      await admin.getByRole("button", { name: "Void it" }).click();
      await expect(admin.getByRole("status")).toContainText(
        "Voided: Plumber was paid by the landlord",
      );

      await admin.goto("/expenses");
      await expect(admin.getByRole("link", { name: /Plumber/ })).toHaveCount(0);
      await expect(
        admin.getByRole("region", { name: "Month total" }),
      ).toContainText("৳1,950.01");
      await admin.getByText(/Voided \(1\)/).click();
      await expect(admin.getByRole("link", { name: /Plumber/ })).toBeVisible();
    });
  });
