import { expect, test, type BrowserContext } from "@playwright/test";

/**
 * Save bonuses get one box per ability (issue #476), against the no-sign-in local app with a seeded
 * player (seed: dm-tool/design/player-wiki/seed-player.mjs in project files):
 *   LOCAL_E2E=1 PLAYER_ID=<auth user id> PLAYER_CAMPAIGN=<campaign id> … playwright test save-bonuses-local
 */
const player = process.env.PLAYER_ID;
const campaign = process.env.PLAYER_CAMPAIGN;
test.skip(!process.env.LOCAL_E2E || !player || !campaign, "needs the local app with a seeded player (LOCAL_E2E, PLAYER_ID, PLAYER_CAMPAIGN)");

async function signInAsPlayer(context: BrowserContext) {
  const res = await fetch("http://127.0.0.1:54399/auth/v1/token?grant_type=refresh_token", {
    method: "POST",
    headers: { "content-type": "application/json", apikey: "local" },
    body: JSON.stringify({ refresh_token: `r-${player}` }),
  });
  const session = await res.json();
  const value = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
  await context.addCookies([{ name: "sb-127-auth-token", value, domain: "localhost", path: "/" }]);
}

test("character page: six save boxes save and come back", async ({ browser }, info) => {
  const ctx = await browser.newContext({ viewport: info.project.name === "phone" ? { width: 390, height: 844 } : { width: 1280, height: 900 } });
  await signInAsPlayer(ctx);
  const page = await ctx.newPage();
  await page.goto(`/play/${campaign}/character`);

  const group = page.getByRole("group", { name: "Save bonuses" });
  await expect(group).toBeVisible();
  for (const a of ["STR", "DEX", "CON", "INT", "WIS", "CHA"]) await expect(group.getByText(a, { exact: true })).toBeVisible();
  await expect(page.locator('input[name="s_saves"]')).toHaveCount(0); // the old single text box is gone

  const values = { Strength: "5", Dexterity: "-1", Constitution: "+4", Intelligence: "", Wisdom: "2", Charisma: "0" };
  for (const [name, v] of Object.entries(values)) await page.getByLabel(`${name} save bonus`).fill(v);
  await page.getByRole("button", { name: "Save character" }).click();
  await page.waitForLoadState("networkidle");

  await page.reload();
  const want = { Strength: "+5", Dexterity: "-1", Constitution: "+4", Intelligence: "", Wisdom: "+2", Charisma: "+0" };
  for (const [name, v] of Object.entries(want)) await expect(page.getByLabel(`${name} save bonus`)).toHaveValue(v);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await ctx.close();
});
