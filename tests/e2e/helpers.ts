import { expect, type Page } from "@playwright/test";

export const PASSWORD = "test-password-123";
export const email = (name: string) =>
  `${name}.${process.env.E2E_RUN}@test.local`;

export async function createAccount(page: Page, address: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(address);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

/** Signs up an app creator (added in global setup) and creates their household. */
export async function createHousehold(
  page: Page,
  creator: string,
  householdName: string,
) {
  await createAccount(page, email(creator));
  await expect(page).toHaveURL(/\/welcome$/);
  await page.getByLabel("Household name").fill(householdName);
  await page.getByLabel("Your name").fill(creator);
  await page.getByRole("button", { name: "Create household" }).click();
  await expect(page).toHaveURL(/\/house$/);
}
