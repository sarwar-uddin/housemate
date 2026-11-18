import { expect, test } from "@playwright/test";

test("signed-out visitors land on sign-in, which fits a phone screen", async ({
  page,
}) => {
  await page.goto("/house");
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page).toHaveTitle("Housemate");
  await expect(
    page.getByRole("heading", { name: "Housemate", level: 1 }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
