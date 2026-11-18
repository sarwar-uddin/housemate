import { expect, type Page, test } from "@playwright/test";
import { householdOfTwo } from "./helpers";

test.describe
  .serial("home", () => {
    let admin: Page;
    let bina: Page;
    const todo = (page: Page) =>
      page.getByRole("region", { name: "Needs doing" });

    test.beforeAll(async ({ browser }) => {
      ({ admin, other: bina } = await householdOfTwo(
        browser,
        "home",
        "Home House",
        "Bina",
      ));
    });

    test("a new household: today's meals need logging, and the activity shows who joined", async () => {
      await admin.goto("/");
      await expect(
        admin.getByRole("region", { name: "Your month" }),
      ).toContainText("You're settled");
      await expect(todo(admin)).toContainText(
        "Today's meals: home, Bina not recorded yet",
      );
      const recent = admin.getByRole("region", { name: "Recent activity" });
      await expect(recent).toContainText("home set up Home House");
      await expect(recent).toContainText("home invited Bina");
      await expect(recent).toContainText("Bina joined");
    });

    test("logging the meals clears that item", async () => {
      await todo(admin)
        .getByRole("link", { name: /Today's meals/ })
        .click();
      await admin.getByRole("button", { name: "No meals for home" }).click();
      await admin
        .getByRole("button", { name: "One more meal for Bina" })
        .click();
      await expect(
        admin.getByRole("listitem", { name: "Bina" }).getByText("Saved"),
      ).toBeVisible();
      await expect(
        admin.getByRole("listitem", { name: "home" }).getByText("Saved"),
      ).toBeVisible();
      await admin
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "Home" })
        .click();
      await expect(admin.getByText(/Today's meals:/)).toHaveCount(0);
    });

    test("a payment waiting for you shows up, and leads to where you confirm it", async () => {
      await bina.goto("/money/pay");
      await bina.getByLabel("Amount (৳)").fill("500");
      await bina.getByRole("button", { name: "Record payment" }).click();
      await expect(bina).toHaveURL(/\/money\/payments$/);

      await admin.goto("/");
      await todo(admin)
        .getByRole("link", { name: "A payment is waiting for you to confirm" })
        .click();
      await expect(
        admin.getByRole("region", { name: "Waiting for you to confirm" }),
      ).toContainText("Bina put ৳500 into the fund");
    });

    test("a bill not yet recorded this month shows until it is", async () => {
      await admin.goto("/expenses/bills/new");
      await admin.getByLabel("Usual amount (৳)").fill("1000");
      await admin.getByText("Equally", { exact: true }).click();
      await admin.getByRole("button", { name: "Save bill" }).click();
      await admin.goto("/");
      const rent = todo(admin).getByRole("link", {
        name: /^Rent (is|was) due on the 7th/,
      });
      await expect(rent).toBeVisible();
      await rent.click();
      await admin.getByRole("button", { name: "Record Rent" }).click();
      await admin.goto("/");
      await expect(
        admin.getByRole("link", { name: /^Rent (is|was) due/ }),
      ).toHaveCount(0);
    });

    test("the full activity feed", async () => {
      await admin.goto("/");
      await admin.getByRole("link", { name: "See all" }).click();
      await expect(
        admin.getByRole("heading", { name: "Activity", level: 1 }),
      ).toBeVisible();
      await expect(
        admin
          .getByText("home recorded Rent", { exact: false })
          .filter({ visible: true }),
      ).toBeVisible();
      await expect(
        admin
          .getByText(
            "Bina recorded ৳500 from Bina into the fund (cash), waiting to be confirmed",
          )
          .filter({ visible: true }),
      ).toBeVisible();
    });
  });
