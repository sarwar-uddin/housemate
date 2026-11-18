import { type Browser, expect, type Page, test } from "@playwright/test";

const run = () => process.env.E2E_RUN as string;
const email = (name: string) => `${name}.${run()}@test.local`;
const PASSWORD = "test-password-123";

async function createAccount(page: Page, address: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(address);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

async function newPhone(browser: Browser) {
  const context = await browser.newContext({ ...test.info().project.use });
  return context.newPage();
}

test.describe
  .serial("invite-only household", () => {
    let anis: Page;

    test.beforeAll(async ({ browser }) => {
      anis = await newPhone(browser);
    });

    test("a stranger cannot create an account", async ({ page }) => {
      await createAccount(page, email("stranger"));
      await expect(page.getByRole("main").getByRole("alert")).toHaveText(
        "Housemate is invite-only. Ask your household admin to invite this Google account.",
      );
      await expect(page).toHaveURL(/\/sign-in$/);
    });

    test("the creator signs up and sets up the household", async () => {
      await createAccount(anis, email("anis"));
      await expect(anis).toHaveURL(/\/welcome$/);
      await anis.getByLabel("Household name").fill("Flat 4B");
      await anis.getByLabel("Your name").fill("Anis");
      await anis.getByRole("button", { name: "Create household" }).click();

      await expect(anis).toHaveURL(/\/house$/);
      await expect(
        anis.getByRole("heading", { name: "Flat 4B" }),
      ).toBeVisible();
      await expect(
        anis.getByText("You are Anis, an admin, and the Manager"),
      ).toBeVisible();
    });

    test("the admin invites Bina", async () => {
      await anis.getByLabel("Name", { exact: true }).fill("বীণা Bina");
      await anis
        .getByLabel("Their Google account email")
        .fill(email("bina").toUpperCase());
      await anis.getByRole("button", { name: "Send invite" }).click();
      await expect(anis.getByRole("status")).toContainText("Invited বীণা Bina");

      const waiting = anis.getByRole("region", { name: "Waiting to join" });
      await expect(waiting.getByText(email("bina"))).toBeVisible();
    });

    test("Bina signs up with the invited email and joins", async ({
      browser,
    }) => {
      const bina = await newPhone(browser);
      await createAccount(bina, email("bina"));
      await expect(bina).toHaveURL(/\/welcome$/);
      await expect(bina.getByText("invited you to Flat 4B")).toBeVisible();
      await bina.getByRole("button", { name: "Join Flat 4B" }).click();

      await expect(bina).toHaveURL(/\/house$/);
      const people = bina.getByRole("region", { name: "People" });
      await expect(people.getByText("Anis", { exact: true })).toBeVisible();
      await expect(people.getByText("বীণা Bina")).toBeVisible();
      // a plain member gets no admin controls
      await expect(
        bina.getByRole("button", { name: "Send invite" }),
      ).toHaveCount(0);
      await expect(
        bina.getByRole("button", { name: "Make admin" }),
      ).toHaveCount(0);
      await bina.context().close();
    });

    test("the admin makes Bina the Manager, so she can't be removed yet", async () => {
      await anis.reload();
      const binaRow = anis
        .getByRole("listitem")
        .filter({ hasText: "বীণা Bina" });
      await binaRow.getByRole("button", { name: "Make Manager" }).click();
      await expect(binaRow.getByText("Manager", { exact: true })).toBeVisible();

      await binaRow.getByRole("button", { name: "Remove" }).click();
      await binaRow
        .getByRole("button", { name: /Tap again to remove/ })
        .click();
      await expect(binaRow.getByRole("alert")).toHaveText(
        "বীণা Bina is the Manager. Choose a new Manager first.",
      );
    });

    test("a cancelled invitation locks that person out", async ({ page }) => {
      await anis.getByLabel("Name", { exact: true }).fill("Chandra");
      await anis
        .getByLabel("Their Google account email")
        .fill(email("chandra"));
      await anis.getByRole("button", { name: "Send invite" }).click();
      const waiting = anis.getByRole("region", { name: "Waiting to join" });
      const row = waiting
        .getByRole("listitem")
        .filter({ hasText: email("chandra") });
      await row.getByRole("button", { name: "Cancel" }).click();
      await expect(row).toHaveCount(0);

      await createAccount(page, email("chandra"));
      await expect(page.getByRole("main").getByRole("alert")).toContainText(
        "Housemate is invite-only",
      );
    });

    test("signing out returns to the sign-in screen", async () => {
      await anis.getByRole("button", { name: "Sign out" }).click();
      await expect(anis).toHaveURL(/\/sign-in$/);
      await anis.goto("/house");
      await expect(anis).toHaveURL(/\/sign-in$/);
    });
  });
