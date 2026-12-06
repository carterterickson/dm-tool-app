import { expect, test } from "@playwright/test";

test("prep sheet prints as ink on white without app chrome or edit controls (T-04.03.05)", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/dev/m1/prep");
  await expect(page.getByRole("button", { name: "Print prep" })).toBeVisible();
  await page.emulateMedia({ media: "print", colorScheme: "dark" });
  await expect(page.getByRole("button", { name: "Print prep" })).toBeHidden();
  await expect(page.locator("header").first()).toBeHidden();
  await expect(page.getByLabel("Add to Key locations and read-aloud")).toBeHidden();
  await expect(page.getByRole("group", { name: "Prep timer" })).toBeHidden();
  await expect(page.getByRole("heading", { name: "Strong start" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Prep steps" })).toBeHidden();
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe("rgb(255, 255, 255)");
});
