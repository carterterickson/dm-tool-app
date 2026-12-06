import { expect, test } from "@playwright/test";

test("bulk lore actions: select entries, add a tag, archive (T-01.01.07)", async ({ page }) => {
  await page.goto("/dev/m1/lore");
  await expect(async () => {
    await page.getByRole("button", { name: "Select", exact: true }).click({ timeout: 1000 });
    await expect(page.getByRole("button", { name: "Done" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByLabel("Select Brann Kettle").check();
  await page.getByLabel("Select Duskport").check();
  const bar = page.getByRole("toolbar", { name: "Bulk actions" });
  await bar.getByLabel("Tag to add").fill("#Harbor");
  await bar.getByRole("button", { name: "Add tag" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Tagged #harbor: 2 entries." })).toBeVisible();
  await expect(page.locator("li, tr").filter({ hasText: "Brann Kettle" })).toContainText("#harbor");

  await page.getByLabel("Select Captain Marrow").check();
  await bar.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Archived: 1 entry." })).toBeVisible();
  await expect(page.getByLabel("Select Captain Marrow")).toHaveCount(0);
});

test("lore view: phones open on the table, laptops on cards, and the toggle is remembered", async ({ page, isMobile }) => {
  await page.goto("/dev/m1/lore");
  const view = page.getByRole("group", { name: "View" });
  const table = page.getByRole("table");
  if (isMobile) await expect(table).toBeVisible();
  else await expect(table).toHaveCount(0);
  await view.getByRole("button", { name: isMobile ? "Cards" : "Table" }).click();
  if (isMobile) await expect(table).toHaveCount(0);
  else await expect(table.getByRole("link", { name: "Brann Kettle" })).toBeVisible();
  await page.reload();
  await expect(view.getByRole("button", { name: isMobile ? "Cards" : "Table" })).toHaveAttribute("aria-pressed", "true");
  // Selecting works in the table too.
  if (!isMobile) {
    await page.getByRole("button", { name: "Select", exact: true }).click();
    await page.getByLabel("Select Duskport").check();
    await expect(page.getByRole("toolbar", { name: "Bulk actions" })).toBeVisible();
  }
});

test("lore gallery: picture-first cards, remembered, and selectable", async ({ page }) => {
  await page.goto("/dev/m1/lore");
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Gallery" }).click();
  const gallery = page.getByRole("list", { name: "Gallery" });
  await expect(gallery.getByRole("link", { name: /Ysolde Varn/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("group", { name: "View" }).getByRole("button", { name: "Gallery" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await page.getByLabel("Select Duskport").check();
  await expect(page.getByRole("toolbar", { name: "Bulk actions" })).toBeVisible();
});
