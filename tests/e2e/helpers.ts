import { type Browser, expect, type Page, test } from "@playwright/test";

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

/** Creator sets up a household and a second person joins it. Returns both pages. */
export async function householdOfTwo(
  browser: Browser,
  creator: string,
  householdName: string,
  member: string,
) {
  const use = test.info().project.use;
  const admin = await (await browser.newContext({ ...use })).newPage();
  await createHousehold(admin, creator, householdName);
  await admin.getByLabel("Name", { exact: true }).fill(member);
  // email unique per spec file (creator is unique per file), name as given
  const memberEmail = email(`${creator}-${member.toLowerCase()}`);
  await admin.getByLabel("Their Google account email").fill(memberEmail);
  await admin.getByRole("button", { name: "Send invite" }).click();
  await expect(admin.getByRole("status")).toContainText("Invited");

  const other = await (await browser.newContext({ ...use })).newPage();
  await createAccount(other, memberEmail);
  await other.getByRole("button", { name: `Join ${householdName}` }).click();
  await expect(other).toHaveURL(/\/$/);
  return { admin, other };
}
