import { expect, type Page, test } from "@playwright/test";
import {
  addMonths,
  monthLabel,
  monthOf,
  todayInDhaka,
} from "../../src/domain/dates";
import { householdOfTwo } from "./helpers";

const lastMonth = addMonths(monthOf(todayInDhaka()), -1);
const lastMonthName = monthLabel(lastMonth);
const lastMonthShort = lastMonthName.split(" ")[0] as string;
const dayInLastMonth = `${lastMonth.slice(0, 8)}03`;

test.describe
  .serial("closing a month", () => {
    let admin: Page;
    let bina: Page;

    test.beforeAll(async ({ browser }) => {
      ({ admin, other: bina } = await householdOfTwo(
        browser,
        "close",
        "Close House",
        "Bina",
      ));
      // last month: ৳600 split equally, paid by the admin; Bina's ৳100 deposit not yet confirmed
      await admin.goto("/expenses/new");
      await admin.getByText("Something else", { exact: true }).click();
      await admin.getByLabel("Amount (৳)").fill("600");
      await admin.getByLabel("What was it?").fill("Gas cylinder");
      await admin.getByLabel("Date").fill(dayInLastMonth);
      await admin
        .getByRole("radio", { name: "close", exact: true })
        .check({ force: true });
      await admin.getByRole("button", { name: "Save expense" }).click();
      await expect(admin).toHaveURL(/\/expenses\?m=/);
      await bina.goto("/money/pay");
      await bina.getByLabel("Amount (৳)").fill("100");
      await bina.getByLabel("Date").fill(dayInLastMonth);
      await bina.getByRole("button", { name: "Record payment" }).click();
      await expect(bina).toHaveURL(/\/money\/payments$/);
    });

    test("review lists what must be sorted first, with a way to fix it", async () => {
      await admin.goto("/money");
      await admin.getByRole("link", { name: /Month end/ }).click();
      await expect(
        admin.getByText(lastMonthName, { exact: true }),
      ).toBeVisible();
      await expect(admin.getByText("Open", { exact: true })).toBeVisible();
      await admin
        .getByRole("button", { name: "Start the month-end review" })
        .click();
      await expect(admin.getByText("In review", { exact: true })).toBeVisible();
      const checklist = admin.getByRole("region", {
        name: "Before it can be finalized",
      });
      await expect(checklist).toContainText(
        "৳100 from Bina to the fund is waiting to be confirmed or rejected",
      );
      await expect(
        admin.getByRole("button", { name: `Finalize ${lastMonthName}` }),
      ).toHaveCount(0);

      await checklist.getByRole("link", { name: "Fix it" }).click();
      await admin.getByRole("button", { name: "Confirm received" }).click();
      await expect(
        admin.getByRole("region", { name: "Waiting for you to confirm" }),
      ).toHaveCount(0);
    });

    test("once everything adds up, the admin finalizes it", async () => {
      await admin.goto(`/money/close?m=${lastMonth.slice(0, 7)}`);
      await expect(
        admin.getByText("Everything is recorded and adds up."),
      ).toBeVisible();
      const balances = admin.getByRole("region", {
        name: "Balances if finalized now",
      });
      await expect(balances).toContainText("owed ৳300");
      await expect(balances).toContainText("owes ৳200");
      await admin
        .getByRole("button", { name: `Finalize ${lastMonthName}` })
        .click();
      await admin
        .getByRole("button", { name: `Yes, finalize ${lastMonthName}` })
        .click();
      await expect(admin.getByText("Finalized", { exact: true })).toBeVisible();
      await expect(
        admin.getByRole("region", { name: "Final balances" }),
      ).toContainText("owes ৳200");
    });

    test("a finalized month can't be changed", async () => {
      await admin.goto("/expenses/new");
      await admin.getByText("Something else", { exact: true }).click();
      await admin.getByLabel("Amount (৳)").fill("50");
      await admin.getByLabel("What was it?").fill("Late receipt");
      await admin.getByLabel("Date").fill(dayInLastMonth);
      await admin.getByRole("button", { name: "Save expense" }).click();
      await expect(admin.getByRole("main").getByRole("alert")).toContainText(
        `${lastMonthName} is finalized`,
      );
    });

    test("this month starts from the finalized balances, and remembers how old the debt is", async () => {
      await bina.goto("/money");
      const mine = bina.getByRole("region", { name: "Your balance" });
      await expect(mine).toContainText("You owe ৳200");
      await expect(mine).toContainText("Owed from earlier months−৳200");
      await expect(mine).toContainText(
        `Of this, ৳200 from ${lastMonthShort} is still owed from before.`,
      );
    });

    test("members can look but only an admin closes or reopens", async () => {
      await bina.goto(`/money/close?m=${lastMonth.slice(0, 7)}`);
      await expect(bina.getByText("An admin closes the month.")).toBeVisible();
      await expect(
        bina.getByRole("button", { name: "Reopen this month" }),
      ).toHaveCount(0);
    });

    test("the admin can reopen it, with a reason", async () => {
      await admin.goto(`/money/close?m=${lastMonth.slice(0, 7)}`);
      await admin.getByRole("button", { name: "Reopen this month" }).click();
      await admin.getByLabel("Why reopen it?").fill("Forgot the water bill");
      await admin.getByRole("button", { name: "Reopen", exact: true }).click();
      await expect(admin.getByText("In review", { exact: true })).toBeVisible();
    });
  });
