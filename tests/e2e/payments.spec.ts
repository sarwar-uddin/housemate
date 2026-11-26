import { expect, type Page, test } from "@playwright/test";
import { householdOfTwo } from "./helpers";

test.describe
  .serial("deposits and payments", () => {
    let manager: Page;
    let bina: Page;
    const balance = (page: Page) =>
      page.getByRole("region", { name: "Your balance" });
    const deposits = (page: Page) =>
      page.getByRole("region", { name: /^Deposits for/ });

    test.beforeAll(async ({ browser }) => {
      ({ admin: manager, other: bina } = await householdOfTwo(
        browser,
        "pay",
        "Pay House",
        "Bina",
      ));
    });

    test("the Manager sets this month's deposits", async () => {
      await manager.goto("/money");
      await expect(deposits(manager)).toContainText(
        "The Manager hasn't set this month's deposits yet.",
      );
      await manager.getByRole("link", { name: "Set deposits" }).click();
      await manager.getByLabel("pay's deposit").fill("12,000");
      await manager.getByLabel("Bina's deposit").fill("9000");
      await manager.getByRole("button", { name: "Save deposits" }).click();
      await expect(manager).toHaveURL(/\/money$/);
      await expect(deposits(manager)).toContainText("৳0 of ৳9,000 paid");
    });

    test("a deposit only counts once the Manager confirms it", async () => {
      await bina.goto("/money/pay");
      await bina.getByLabel("Amount (৳)").fill("9000");
      await bina.getByLabel("How?").selectOption("bkash");
      await bina.getByLabel("Transaction ID (optional)").fill("TRX-1001");
      await bina.getByRole("button", { name: "Record payment" }).click();
      await expect(bina).toHaveURL(/\/money\/payments$/);
      await expect(
        bina.getByRole("listitem", { name: "Bina put ৳9,000 into the fund" }),
      ).toContainText("waiting for pay (the Manager)");
      await bina.goto("/money");
      await expect(balance(bina)).toContainText("You're settled");

      await manager.goto("/money");
      await expect(manager.getByText("1 waiting for you")).toBeVisible();
      await manager.getByRole("link", { name: /Payments/ }).click();
      const item = manager
        .getByRole("region", { name: "Waiting for you to confirm" })
        .getByRole("listitem");
      await expect(item).toContainText("bKash · TRX-1001");
      await item.getByRole("button", { name: "Confirm received" }).click();
      await expect(
        manager.getByRole("region", { name: "Waiting for you to confirm" }),
      ).toHaveCount(0);

      await bina.goto("/money");
      await expect(balance(bina)).toContainText("You're owed ৳9,000");
      await expect(balance(bina)).toContainText(
        /Deposit into the fund · \d{1,2} [A-Z][a-z]{2}\+৳9,000/,
      );
      // the line opens that payment in the list
      await expect(
        balance(bina).getByRole("link", { name: /Deposit into the fund/ }),
      ).toHaveAttribute(
        "href",
        /^\/money\/payments\?m=\d{4}-\d{2}#payment-[0-9a-f-]{36}$/,
      );
      await expect(deposits(bina)).toContainText("৳9,000 of ৳9,000 paid");
    });

    test("a payment that didn't arrive is rejected with a reason and never counts", async () => {
      await bina.goto("/money/pay");
      await bina.getByText("I paid someone", { exact: true }).click();
      await bina.getByLabel("Amount (৳)").fill("500");
      await bina.getByRole("button", { name: "Record payment" }).click();
      await expect(bina).toHaveURL(/\/money\/payments$/);

      await manager.goto("/money/payments");
      const item = manager
        .getByRole("region", { name: "Waiting for you to confirm" })
        .getByRole("listitem");
      await item.getByRole("button", { name: "Not received" }).click();
      await item
        .getByLabel("Why are you rejecting it?")
        .fill("No cash came in");
      await item.getByRole("button", { name: "Reject it" }).click();
      await expect(
        manager.getByRole("listitem", { name: "Bina paid pay ৳500" }),
      ).toContainText("rejected: No cash came in");

      await bina.goto("/money");
      await expect(balance(bina)).toContainText("You're owed ৳9,000");
    });

    test("the Manager undoes a confirmed deposit; it counts once the resident confirms", async () => {
      await manager.goto("/money/payments");
      const deposit = manager.getByRole("listitem", {
        name: "Bina put ৳9,000 into the fund",
      });
      await deposit.getByRole("button", { name: "Undo this payment" }).click();
      await expect(deposit).toContainText("It counts once Bina confirms it.");
      await deposit.getByLabel("Why undo it?").fill("Bina's bKash bounced");
      await deposit.getByRole("button", { name: "Undo it" }).click();
      await expect(
        manager.getByRole("listitem", { name: "The fund paid Bina ৳9,000" }),
      ).toContainText("waiting for Bina");

      await bina.goto("/money/payments");
      await bina
        .getByRole("region", { name: "Waiting for you to confirm" })
        .getByRole("button", { name: "Confirm received" })
        .click();
      await bina.goto("/money");
      await expect(balance(bina)).toContainText("You're settled");
    });

    test("a waiting payment is edited; a confirmed one is fixed in one step", async () => {
      await bina.goto("/money/pay");
      await bina.getByLabel("Amount (৳)").fill("1000");
      await bina.getByRole("button", { name: "Record payment" }).click();
      await expect(bina).toHaveURL(/\/money\/payments$/);
      const waiting = bina.getByRole("listitem", {
        name: "Bina put ৳1,000 into the fund",
      });
      await waiting.getByRole("button", { name: "Edit" }).click();
      await waiting.getByLabel("Amount (৳)").fill("1200");
      await waiting.getByRole("button", { name: "Save the fix" }).click();
      await expect(bina.getByText("Payment changed")).toBeVisible();
      await expect(
        bina.getByRole("listitem", { name: "Bina put ৳1,200 into the fund" }),
      ).toContainText("waiting for pay (the Manager)");

      await manager.goto("/money/payments");
      await manager
        .getByRole("region", { name: "Waiting for you to confirm" })
        .getByRole("button", { name: "Confirm received" })
        .click();
      await expect(
        manager.getByRole("region", { name: "Waiting for you to confirm" }),
      ).toHaveCount(0);

      await bina.goto("/money/payments");
      const confirmed = bina.getByRole("listitem", {
        name: "Bina put ৳1,200 into the fund",
      });
      await confirmed
        .getByRole("button", { name: "Fix date or amount" })
        .click();
      await confirmed.getByLabel("Amount (৳)").fill("1500");
      await confirmed.getByRole("button", { name: "Save the fix" }).click();
      await expect(bina.getByText("Payment fixed")).toBeVisible();
      await expect(confirmed).toContainText("undone");
      await expect(
        bina.getByRole("listitem", { name: "The fund paid Bina ৳1,200" }),
      ).toContainText("Confirmed");
      await expect(
        bina.getByRole("listitem", { name: "Bina put ৳1,500 into the fund" }),
      ).toContainText("waiting for pay (the Manager)");
    });
  });
