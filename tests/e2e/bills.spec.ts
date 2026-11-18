import { expect, type Page, test } from "@playwright/test";
import {
  addMonths,
  monthLabel,
  monthOf,
  todayInDhaka,
} from "../../src/domain/dates";
import { householdOfTwo } from "./helpers";

const thisMonth = monthOf(todayInDhaka());
const lastMonthName = monthLabel(addMonths(thisMonth, -1));

test.describe
  .serial("monthly bills", () => {
    let admin: Page;
    let bina: Page;

    test.beforeAll(async ({ browser }) => {
      ({ admin, other: bina } = await householdOfTwo(
        browser,
        "bills",
        "Bill House",
        "Bina",
      ));
    });

    test("an admin sets up rent with fixed shares that must add up", async () => {
      await admin.goto("/expenses");
      await admin.getByRole("link", { name: /Monthly bills/ }).click();
      await expect(admin.getByText("No bills set up yet.")).toBeVisible();
      await admin.getByRole("link", { name: "Add a bill" }).click();
      await admin.getByLabel("Usual amount (৳)").fill("15,000");
      await admin.getByLabel("bills's share").fill("9000");
      await admin.getByLabel("Bina's share").fill("5000");
      await admin.getByRole("button", { name: "Save bill" }).click();
      await expect(admin.getByRole("main").getByRole("alert")).toHaveText(
        "The shares must add up to the bill's amount.",
      );
      await admin.getByLabel("Bina's share").fill("6000");
      await admin.getByRole("button", { name: "Save bill" }).click();
      const rent = admin.getByRole("listitem", { name: "Rent" });
      await expect(rent).toContainText("৳15,000");
      await expect(rent).toContainText("Due on the 7th · fixed shares");
    });

    test("last month's rent, paid this month, counts this month", async () => {
      await admin
        .getByRole("listitem", { name: "Rent" })
        .getByRole("link", { name: "Record this month's payment" })
        .click();
      await expect(admin.getByLabel("Amount paid (৳)")).toHaveValue("15,000");
      await expect(
        admin.getByRole("radio", { name: lastMonthName }),
      ).toBeChecked();
      await expect(admin.getByRole("region", { name: "Shares" })).toContainText(
        "৳9,000",
      );
      await admin.getByRole("button", { name: "Record Rent" }).click();
      await expect(admin.getByRole("listitem", { name: "Rent" })).toContainText(
        "৳15,000 from the fund",
      );

      await admin.goto("/expenses");
      await expect(admin.getByRole("link", { name: /^Rent ·/ })).toContainText(
        `for ${lastMonthName.split(" ")[0]}`,
      );
    });

    test("WiFi comes in higher than usual: flagged, then split by an admin", async () => {
      await admin.goto("/expenses/bills/new");
      await admin
        .getByLabel("Bill", { exact: true })
        .selectOption({ label: "WiFi" });
      await admin.getByLabel("Name").fill("WiFi");
      await admin.getByLabel("Usual amount (৳)").fill("1200");
      await admin.getByLabel("Due day").fill("10");
      await admin.getByLabel("bills's share").fill("600");
      await admin.getByLabel("Bina's share").fill("600");
      await admin.getByRole("button", { name: "Save bill" }).click();

      await admin
        .getByRole("listitem", { name: "WiFi" })
        .getByRole("link", { name: "Record this month's payment" })
        .click();
      await admin.getByLabel("Amount paid (৳)").fill("1300");
      await expect(admin.getByRole("region", { name: "Shares" })).toContainText(
        "isn't the usual ৳1,200",
      );
      await admin.getByRole("radio", { name: "Bina" }).check({ force: true });
      await admin.getByRole("button", { name: "Record WiFi" }).click();
      const wifi = admin.getByRole("listitem", { name: "WiFi" });
      await expect(wifi).toContainText("Needs an admin to split it");

      await wifi.getByRole("link", { name: /Paid in/ }).click();
      await expect(admin.getByRole("status")).toContainText(
        "Until then it isn't counted",
      );
      await admin
        .getByLabel("bills's share")
        .filter({ visible: true })
        .fill("700");
      await expect(admin.getByText("৳600 still to share.")).toBeVisible();
      await admin
        .getByLabel("Bina's share")
        .filter({ visible: true })
        .fill("600");
      await expect(admin.getByText("Adds up.")).toBeVisible();
      await admin.getByRole("button", { name: "Save split" }).click();
      await expect(admin.getByText("Until then it isn't counted")).toHaveCount(
        0,
      );
      await expect(
        admin.getByRole("region", { name: "Split by amount" }),
      ).toContainText("৳700");
      await expect(
        admin.getByRole("region", { name: "History" }),
      ).toContainText("re-split WiFi (৳1,300)");
    });

    test("changing rent from next month leaves this month's record alone", async () => {
      await admin.goto("/expenses/bills");
      await admin
        .getByRole("listitem", { name: "Rent" })
        .getByRole("link", { name: "Change amount or split" })
        .click();
      await admin.getByText("Equally", { exact: true }).click();
      await admin
        .getByRole("radio", { name: monthLabel(addMonths(thisMonth, 1)) })
        .check({ force: true });
      await admin.getByRole("button", { name: "Save bill" }).click();
      await expect(admin.getByRole("listitem", { name: "Rent" })).toContainText(
        "fixed shares",
      );

      await admin
        .getByRole("listitem", { name: "Rent" })
        .getByRole("link", { name: /Paid in/ })
        .click();
      await expect(
        admin.getByRole("region", { name: "Split by amount" }),
      ).toContainText("৳9,000");
    });

    test("a member can record bills but not change how they're set up", async () => {
      await bina.goto("/expenses/bills");
      await expect(bina.getByRole("listitem", { name: "Rent" })).toBeVisible();
      await expect(bina.getByRole("link", { name: "Add a bill" })).toHaveCount(
        0,
      );
      await expect(
        bina.getByRole("link", { name: "Change amount or split" }),
      ).toHaveCount(0);
      await bina.goto("/expenses/bills/new");
      await expect(bina).toHaveURL(/\/expenses\/bills$/);
    });
  });
