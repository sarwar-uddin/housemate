import { expect, test } from "@playwright/test";

test("home page loads on a phone without sideways scrolling", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Housemate");
  await expect(
    page.getByRole("heading", { name: "Housemate", level: 1 }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
