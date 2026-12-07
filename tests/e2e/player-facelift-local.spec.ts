import { expect, test } from "@playwright/test";

/**
 * Player portal facelift (Dec 7, Carter's picks): a left rail on laptops with the campaign and the
 * player's character on top, bottom tabs on phones, and wiki entries laid out like the DM's page.
 * Runs against the local app (LOCAL_E2E=1, `PORT=3100 pnpm local`), where the DM opens /dev/m5.
 */
test.skip(!process.env.LOCAL_E2E, "needs the local app");

test("rail on laptops, bottom tabs on phones", async ({ page, isMobile }) => {
  await page.goto("/dev/m5/home");
  const rail = page.getByTestId("player-rail");
  if (isMobile) {
    await expect(rail).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Player sections" }).last()).toBeVisible();
  } else {
    await expect(rail).toBeVisible();
    for (const name of ["Home", "My turn", "Character", "Journal", "Wiki", "Maps", "Recaps", "Party"]) {
      await expect(rail.getByRole("link", { name, exact: true })).toBeVisible();
    }
    await expect(rail.getByRole("link", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("wiki entry: name card, connections, at a glance", async ({ page }) => {
  await page.goto("/dev/m5/entity");
  await expect(page.getByRole("heading", { level: 1, name: "Ysolde Varn" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Pitch an addition" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Connections" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "At a glance" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
