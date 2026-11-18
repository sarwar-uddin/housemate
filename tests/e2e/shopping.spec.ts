import { expect, type Page, test } from "@playwright/test";
import { householdOfTwo } from "./helpers";

test.describe
  .serial("to-buy list", () => {
    let admin: Page;
    let bina: Page;

    test.beforeAll(async ({ browser }) => {
      ({ admin, other: bina } = await householdOfTwo(
        browser,
        "shop",
        "Shop House",
        "Bina",
      ));
    });

    test("anyone adds things, optionally for someone", async () => {
      await admin.goto("/expenses");
      await admin.getByRole("link", { name: /To-buy list/ }).click();
      await expect(admin.getByText("Nothing to buy right now.")).toBeVisible();
      await admin.getByLabel("Add something to buy").fill("Eggs");
      await admin.getByLabel("How much").fill("2 dozen");
      await admin
        .getByLabel("Who should buy it?")
        .selectOption({ label: "Bina" });
      await admin.getByRole("button", { name: "Add to the list" }).click();
      await expect(admin.getByRole("listitem", { name: "Eggs" })).toContainText(
        "2 dozen",
      );
      await admin.getByLabel("Add something to buy").fill("Onions");
      await admin
        .getByLabel("Who should buy it?")
        .selectOption({ label: "Anyone" });
      await admin.getByRole("button", { name: "Add to the list" }).click();
      await expect(
        admin.getByRole("region", { name: /To buy \(2\)/ }),
      ).toBeVisible();
    });

    test("the person asked is told, on Home and by notification", async () => {
      await bina.goto("/");
      await expect(
        bina.getByRole("region", { name: "Needs doing" }),
      ).toContainText("To buy for the house: Eggs");
      await bina.goto("/notifications");
      await expect(
        bina.getByRole("button", { name: /Please buy Eggs/ }),
      ).toContainText("2 dozen");
    });

    test("ticking what was bought and adding the cost links the two", async () => {
      await bina.goto("/shopping");
      await bina.getByLabel("Select Eggs").check();
      await bina.getByLabel("Select Onions").check();
      await bina
        .getByRole("button", { name: "Bought these 2, add the cost" })
        .click();
      await expect(bina.getByLabel("What was it?")).toHaveValue(
        "Eggs (2 dozen), Onions",
      );
      await bina.getByLabel("Amount (৳)").fill("320");
      await bina.getByRole("button", { name: "Save expense" }).click();
      await expect(bina).toHaveURL(/\/expenses\?m=/);

      await bina.goto("/shopping");
      await expect(bina.getByText("Nothing to buy right now.")).toBeVisible();
      const lately = bina.getByRole("region", { name: "Bought lately" });
      await expect(lately).toContainText("Eggs");
      await lately.getByRole("link", { name: "cost" }).first().click();
      await expect(bina.getByText("৳320", { exact: true })).toBeVisible();

      await bina.goto("/activity");
      await expect(bina.getByText("Bina bought Eggs, Onions")).toBeVisible();
    });

    test("taking something off the list", async () => {
      await admin.goto("/shopping");
      await admin.getByLabel("Add something to buy").fill("Rice");
      await admin.getByRole("button", { name: "Add to the list" }).click();
      await admin
        .getByRole("button", { name: "Take Rice off the list" })
        .click();
      await expect(admin.getByText("Nothing to buy right now.")).toBeVisible();
    });
  });
