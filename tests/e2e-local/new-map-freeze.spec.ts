import { expect, test } from "@playwright/test";

/**
 * Carter's notes on cards #410/#406: opening a new Crypt map from the New map sheet froze the
 * whole app until a reload. Next keeps the Maps page hidden (Activity) instead of unmounting it,
 * so the sheet's modal <dialog> stayed modal and made the map maker inert.
 */
test("New map → Crypt: the map maker can be clicked right away", async ({ page }) => {
  await page.goto("/worlds");
  await expect(page.getByRole("button", { name: /(Load|Reset) sample world/ })).toBeVisible();
  const sample = page.getByRole("link", { name: /Sample: The Saltmarch/ }).first();
  if (await sample.count()) await sample.click();
  else await page.getByRole("button", { name: "Load sample world" }).click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}/);
  const world = page.url().match(/\/w\/[0-9a-f-]{36}/)![0];

  await page.goto(`${world}/maps`);
  await page.getByRole("button", { name: "New map" }).click();
  await page.getByRole("dialog", { name: "New map" }).getByRole("link", { name: /^Crypt/ }).click();
  await expect(page).toHaveURL(/\/maps\/build\?t=crypt/);

  // No modal dialog left behind, and the page answers clicks.
  await expect.poll(() => page.evaluate(() => document.querySelectorAll("dialog:modal").length)).toBe(0);
  await page.getByRole("button", { name: "Reroll this template" }).click({ timeout: 3000 });

  // Back to Maps: the sheet is closed, and New map opens it again.
  await page.goBack();
  await expect(page.getByRole("dialog", { name: "New map" })).toBeHidden();
  await page.getByRole("button", { name: "New map" }).click();
  await expect(page.getByRole("dialog", { name: "New map" })).toBeVisible();
});
