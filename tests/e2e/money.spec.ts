import { expect, type Page, test } from "@playwright/test";
import { householdOfTwo } from "./helpers";

test.describe
  .serial("this month so far", () => {
    let me: Page;
    let bina: Page;

    test.beforeAll(async ({ browser }) => {
      ({ admin: me, other: bina } = await householdOfTwo(
        browser,
        "money",
        "Money House",
        "Bina",
      ));
    });

    test("before anything happens, everyone is settled", async () => {
      await me
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "Money" })
        .click();
      await expect(
        me.getByRole("region", { name: "Your balance" }),
      ).toContainText("You're settled");
      await expect(
        me.getByRole("region", { name: "Your balance" }),
      ).toContainText("Nothing yet this month.");
    });

    test("meals, groceries and electricity turn into exact balances, explained line by line", async () => {
      // meals today: me 2, Bina 1
      await me.goto("/meals");
      await me.getByRole("button", { name: "One more meal for money" }).click();
      await me.getByRole("button", { name: "One more meal for money" }).click();
      await me.getByRole("button", { name: "One more meal for Bina" }).click();
      await expect(
        me.getByRole("listitem", { name: "Bina" }).getByText("Saved"),
      ).toBeVisible();
      await expect(
        me.getByRole("listitem", { name: "money" }).getByText("Saved"),
      ).toBeVisible();

      // groceries ৳300 paid by me; electricity ৳100 from the fund
      await me.goto("/expenses/new");
      await me.getByLabel("Amount (৳)").fill("300");
      await me
        .getByRole("radio", { name: "money", exact: true })
        .check({ force: true });
      await me.getByRole("button", { name: "Save expense" }).click();
      await expect(me).toHaveURL(/\/expenses\?m=/);
      await me.goto("/expenses/new");
      await me.getByText("Electricity", { exact: true }).click();
      await me.getByLabel("Amount (৳)").fill("100");
      await me.getByRole("button", { name: "Save expense" }).click();
      await expect(me).toHaveURL(/\/expenses\?m=/);

      await me.goto("/money");
      const mine = me.getByRole("region", { name: "Your balance" });
      // 300 − 2 meals × 100 − 50 electricity = +50
      await expect(mine).toContainText("You're owed ৳50");
      await expect(mine).toContainText("You paid for Groceries+৳300");
      await expect(mine).toContainText("Your 2 meals at about ৳100 each−৳200");
      await expect(mine).toContainText("Your share of electricity−৳50");
      await expect(me.getByText("owes ৳150")).toBeVisible();
      await expect(
        me.getByRole("region", { name: "This month" }),
      ).toContainText("৳300 ÷ 3");

      // nobody has put money into the fund yet, so it is "overspent" by ৳100
      await expect(
        me.getByRole("region", { name: "Before the month can close" }),
      ).toContainText("the fund has spent ৳100 more than was put in");
    });

    test("Bina sees the same numbers from her side", async () => {
      await bina.goto("/money");
      await expect(
        bina.getByRole("region", { name: "Your balance" }),
      ).toContainText("You owe ৳150");
      await expect(bina.getByText("owed ৳50")).toBeVisible();
    });
  });
