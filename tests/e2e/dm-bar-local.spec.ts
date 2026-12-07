import { expect, test } from "@playwright/test";

/**
 * The DM looking at their own players' portal always has a way back (Carter, Dec 7).
 * Runs against the no-sign-in local app, where the DM is signed in:
 *   LOCAL_E2E=1 PLAYER_CAMPAIGN=<sample campaign id> … playwright test dm-bar-local
 */
const campaign = process.env.PLAYER_CAMPAIGN;
test.skip(!process.env.LOCAL_E2E || !campaign, "needs the local app (LOCAL_E2E, PLAYER_CAMPAIGN)");

test("every player page shows the DM a Back to DM view link", async ({ page }) => {
  const play = `/play/${campaign}`;
  for (const path of ["", "/handouts", "/wiki", "/rules"]) {
    await page.goto(`${play}${path}`);
    const bar = page.getByTestId("dm-bar");
    await expect(bar, path || "home").toBeVisible();
    await expect(bar.getByRole("link", { name: "Back to DM view" })).toHaveAttribute("href", /^\/w\/[0-9a-f-]{36}\//);
  }

  // A wiki page goes back to the same entry in the DM's wiki.
  await page.goto(`${play}/wiki`);
  await page.locator(`a[href^="${play}/wiki/"]:not([href$="/new"])`).first().click();
  await expect(page).toHaveURL(/\/wiki\/[0-9a-f-]{36}/);
  const back = page.getByTestId("dm-bar").getByRole("link", { name: "Back to DM view" });
  await expect(back).toHaveAttribute("href", /\/lore\/[0-9a-f-]{36}\?campaign=/);
  await back.click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}\/lore\/[0-9a-f-]{36}/);
  // Next keeps the previous route mounted but hidden, so count only what shows.
  await expect(page.getByTestId("dm-bar").filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
