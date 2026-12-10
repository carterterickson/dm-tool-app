import { expect, test } from "@playwright/test";

test("N or + opens the Add shelf with every group, and a typed name carries into the flow (T-01.01.06)", async ({ page, isMobile }) => {
  await page.goto("/dev/m1/lore");
  const dialog = page.getByRole("dialog", { name: "Create new" });
  await expect(async () => {
    if (isMobile) await page.getByRole("button", { name: "Add something new" }).click({ timeout: 1000 });
    else await page.keyboard.press("n");
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  const groups = dialog.getByRole("group", { name: "Groups" });
  for (const g of ["People", "Places", "Factions & gods", "Story", "Session prep", "Props", "Rules", "Notes"])
    await expect(groups.getByRole("button", { name: g, exact: true })).toBeVisible();
  // A group button opens its kinds underneath.
  await groups.getByRole("button", { name: "Places", exact: true }).click();
  await expect(groups.getByRole("button", { name: "Places", exact: true })).toHaveAttribute("aria-expanded", "true");
  await expect(dialog.getByRole("listbox", { name: "Places: things you can add" }).getByRole("option", { name: /^Place\b/ })).toBeVisible();
  // The search box filters the shelf.
  await dialog.getByLabel("Search or name").fill("monster");
  await expect(dialog.getByRole("option", { name: "Creature", exact: true })).toBeVisible();
  await expect(dialog.getByRole("option", { name: "Faction", exact: true })).toHaveCount(0);
  // Text that matches no type is a name for the new entry.
  await dialog.getByLabel("Search or name").fill("Brine Witch");
  await expect(dialog.getByText("Add “Brine Witch” as…")).toBeVisible();
  const nav = page.waitForRequest((r) => r.url().includes("/lore/new?type=faction&name=Brine+Witch"));
  await dialog.getByRole("button", { name: "Factions & gods", exact: true }).click();
  await dialog.getByRole("listbox").getByRole("option", { name: "Faction", exact: true }).click();
  await nav;
});

test("typing n in a field or pressing N in the cockpit does not open Create new", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcut");
  await page.goto("/dev/m1/form");
  const notes = page.getByLabel("Notes", { exact: true });
  await notes.click();
  await notes.press("End");
  await notes.pressSequentially(" n");
  await expect(page.getByRole("dialog", { name: "Create new" })).toBeHidden();
  await page.goto("/dev/m1/cockpit");
  await expect(page.getByText("Mira's turn")).toBeVisible();
  await page.locator("body").click({ position: { x: 5, y: 300 } });
  await page.keyboard.press("n");
  await expect(page.getByRole("dialog", { name: "Create new" })).toBeHidden();
});
