// Filters are grouped dropdowns, not rows of chips (Lore, Library, Maps, Assets).
import { expect, test } from "@playwright/test";

test("lore: type and tag dropdowns are grouped and filter the list", async ({ page }) => {
  await page.goto("/dev/m1/lore");
  const filters = page.getByRole("search", { name: "Filter lore" });
  const type = filters.getByLabel("Type");
  await expect(type).toHaveValue("");
  // Types sit under group headings, with counts.
  await expect(type.locator('optgroup[label="People & cultures"] option').first()).toHaveText(/^NPCs \(\d+\)$/);
  await expect(type.locator('optgroup[label="Places"] option').first()).toHaveText(/^Places \(\d+\)$/);
  // No chip rows left.
  await expect(page.getByRole("navigation", { name: "Types" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Tags" })).toHaveCount(0);

  await type.selectOption("npc");
  await expect(page).toHaveURL(/\/dev\/m1\/lore\?type=npc$/);
  await expect(page.getByRole("heading", { level: 2, name: "NPCs" })).toBeVisible();
  await expect(page.getByText("Ysolde Varn").first()).toBeVisible();
  await expect(page.getByText("The Tide Guild", { exact: true })).toHaveCount(0);

  // Tag keeps the type.
  await filters.getByLabel("Tag").selectOption("duskport");
  await expect(page).toHaveURL(/type=npc&tag=duskport$/);
  await expect(page.getByText("Captain Marrow", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Brann Kettle").first()).toBeVisible();

  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/dev\/m1\/lore$/);
  await expect(filters.getByLabel("Type")).toHaveValue("");
});

test("map gallery: tag dropdown narrows the maps", async ({ page }) => {
  await page.goto("/dev/m4/maps");
  const main = page.getByRole("main");
  const tag = main.getByLabel("Tag");
  await expect(tag.locator("option").first()).toHaveText("All tags");
  await tag.selectOption("forest");
  await expect(main.getByRole("link", { name: /Greywood/ })).toBeVisible();
  await expect(main.getByRole("link", { name: /Salt road ambush/ })).toBeVisible();
  await expect(main.getByRole("link", { name: /Saltmere town/ })).toHaveCount(0);
  await tag.selectOption("");
  await expect(main.getByRole("link", { name: /Saltmere town/ }).or(main.getByRole("link", { name: /Shattered Coast/ })).first()).toBeVisible();
});

test("assets: tag dropdown sits beside search and kind", async ({ page }) => {
  await page.goto("/dev/m4/assets");
  const tag = page.getByLabel("Tag", { exact: true });
  await expect(tag.locator("option").first()).toHaveText("All tags");
  const first = await tag.locator("optgroup option").first().getAttribute("value");
  await tag.selectOption(first!);
  const list = page.getByLabel("Asset list");
  await expect(list.getByRole("button").first()).toBeVisible();
});
