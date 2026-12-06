// Library browse (T-12.11) on the dev preview: grouped type dropdown, type filters, entry links.
import { expect, test } from "@playwright/test";

test("browse by type with that type's filters", async ({ page }) => {
  await page.goto("/dev/library");
  const type = page.getByLabel("Type", { exact: true });
  await expect(type).toHaveValue("");
  await expect(type.locator("optgroup")).toHaveCount(4);
  await type.selectOption("creature");
  await expect(page).toHaveURL(/kind=creature/);
  await expect(page.getByLabel("CR from")).toBeVisible();
  await expect(page.getByLabel("Level")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Ash Wight/ })).toHaveAttribute(
    "href",
    /^\/library\/e\//,
  );
  await type.selectOption("spell");
  await expect(page.getByLabel("Level")).toBeVisible();
  await expect(page.getByText("Ember Lance")).toBeVisible();
  await type.selectOption("");
  await expect(page).toHaveURL(/\/dev\/library$/);
  await page.getByRole("link", { name: "Next →" }).click();
  await expect(page).toHaveURL(/page=2/);
});

test("Clear resets the filter fields, not just the results", async ({
  page,
}) => {
  await page.goto("/dev/library?book=00000000-0000-4000-8000-000000000b02");
  await expect(page.getByLabel("Book")).toHaveValue(/b02$/);
  await page.getByRole("link", { name: "Clear" }).click();
  await expect(page).toHaveURL(/\/dev\/library$/);
  await expect(page.getByLabel("Book")).toHaveValue("");
});

test("laptop: search and filters stay put while only the results scroll", async ({ page, isMobile }) => {
  await page.goto("/dev/library/split?kind=creature");
  // Filters are always open: no click to reveal them.
  await expect(page.getByLabel("CR from")).toBeVisible();
  await expect(page.locator("summary", { hasText: "Filters" })).toHaveCount(0);
  if (isMobile) return;
  const results = page.getByTestId("library-results");
  expect(await results.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await results.hover();
  await page.mouse.wheel(0, 2000);
  await expect.poll(() => results.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  // Search and the type filter are still on screen after scrolling the list.
  await expect(page.locator("#q")).toBeInViewport();
  await expect(page.getByLabel("Type", { exact: true })).toBeInViewport();
  // The page itself doesn't scroll, and the whole panel fits the window.
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const panel = await results.evaluate((el) => el.closest(".lg\\:rounded-xl")!.getBoundingClientRect().bottom);
  expect(panel).toBeLessThanOrEqual(page.viewportSize()!.height);
});
