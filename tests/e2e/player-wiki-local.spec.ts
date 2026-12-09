import { expect, test, type BrowserContext } from "@playwright/test";

/**
 * Players' wiki upgrade (Carter's note on card #327), against the no-sign-in local app with a
 * seeded player (seed: dm-tool/design/player-wiki/seed-player.mjs in project files):
 *   LOCAL_E2E=1 PLAYER_ID=<auth user id> PLAYER_CAMPAIGN=<campaign id> … playwright test player-wiki-local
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

test("players' wiki: views, filters, rules, and a New entry that reaches the DM's Inbox", async ({ browser }, info) => {
  const name = `Harbor master ${info.project.name} ${Date.now()}`;
  const ctx = await browser.newContext({ viewport: info.project.name === "phone" ? { width: 390, height: 844 } : { width: 1280, height: 900 } });
  await signInAsPlayer(ctx);
  const page = await ctx.newPage();
  const play = `/play/${campaign}`;

  // Same shape as the DM's wiki.
  await page.goto(`${play}/wiki`);
  await expect(page.getByRole("heading", { level: 1, name: "Wiki" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Books and rules" })).toBeVisible();
  await expect(page.getByRole("link", { name: "New entry" })).toBeVisible();
  const views = page.getByRole("group", { name: "View" });
  for (const v of ["Cards", "Gallery", "Table"]) await expect(views.getByRole("button", { name: v })).toBeVisible();
  await views.getByRole("button", { name: "Gallery" }).click();
  await expect(page.getByRole("list", { name: "Gallery" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Select" })).toHaveCount(0);

  // Open a page, then it shows under Recently viewed.
  await page.getByRole("list", { name: "Gallery" }).getByRole("link").first().click();
  await expect(page).toHaveURL(/\/wiki\/[0-9a-f-]{36}/);
  const opened = (await page.getByRole("heading", { level: 1 }).textContent())!.trim();
  await page.goto(`${play}/wiki`);
  await expect(page.getByRole("navigation", { name: "Recently viewed" }).getByRole("link", { name: new RegExp(opened) })).toBeVisible();

  // Books and rules: search the free rules.
  await page.getByRole("link", { name: "Books and rules" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Books and rules" })).toBeVisible();
  // Browse without typing (#480): every shelf in named groups, one click to an entry.
  await expect(page.getByRole("heading", { level: 2, name: /Spells/ })).toBeVisible();
  await expect(page.getByRole("list", { name: "Spells: Cantrips" })).toBeVisible();
  // Defaults to every rule of the campaign's system (#420).
  if (info.project.name === "phone") await expect(page.getByLabel("Jump to")).toContainText("All D&D 5e (2024) rules");
  else await expect(page.getByRole("navigation", { name: "Shelves" })).toContainText("All D&D 5e (2024) rules");
  await expect(page.getByRole("list", { name: "Conditions" }).getByRole("link", { name: "Grappled" })).toBeVisible();
  // Suggestions under the box as you type; Arrow + Enter opens one.
  await page.getByLabel("Search the rules").fill("grap");
  const suggestions = page.getByRole("listbox", { name: "Suggestions" });
  await expect(suggestions.getByRole("option", { name: /Grappled/ })).toBeVisible();
  await page.getByLabel("Search the rules").press("ArrowDown");
  await page.getByLabel("Search the rules").press("Enter");
  await expect(page).toHaveURL(/\/rules\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { level: 1, name: /Grappl/ })).toBeVisible();
  await page.goBack();
  await page.getByLabel("Search the rules").fill("grappled");
  await page.getByLabel("Search the rules").press("Enter");
  await page.getByRole("list", { name: "Results" }).getByRole("link", { name: /Grappled/ }).first().click();
  await expect(page.getByText(/Speed/).first()).toBeVisible();

  // New entry goes to the DM.
  await page.goto(`${play}/wiki/new`);
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("What you know").fill("She took a bribe from the guild.");
  await page.getByRole("button", { name: "Send to the DM" }).click();
  await expect(page.getByRole("status")).toContainText(`Sent “${name}”`);
  await expect(page.getByRole("region", { name: "Your entries" }).or(page.locator("section", { hasText: "Your entries" })).first()).toContainText("Waiting for your DM");

  // The DM (no sign-in locally) sees it in the Inbox and adds it.
  const dm = await browser.newContext();
  const dmPage = await dm.newPage();
  await dmPage.goto("/worlds");
  await dmPage.getByRole("link", { name: /Sample: The Saltmarch/ }).first().click();
  await expect(dmPage).toHaveURL(/\/w\/[0-9a-f-]{36}/);
  const world = dmPage.url().match(/\/w\/[0-9a-f-]{36}/)![0];
  await dmPage.goto(`${world}/inbox`);
  const box = dmPage.getByTestId("from-players");
  const item = box.getByRole("listitem").filter({ hasText: name });
  await expect(item).toBeVisible();
  await item.getByRole("button", { name: "Add to wiki" }).click();
  await expect(box.getByText(name)).toHaveCount(0);

  // The player now finds it in the wiki.
  await page.goto(`${play}/wiki/new`);
  await expect(page.getByRole("link", { name })).toBeVisible();
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByText("Player-authored")).toBeVisible();
  await ctx.close();
  await dm.close();
});
