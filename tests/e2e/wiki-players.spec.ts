import { expect, test } from "@playwright/test";

/**
 * Stage 9 proof: one wiki, filtered for players by the server. Runs against the no-sign-in local app
 * (real Postgres rules, the Saltmarch sample):
 *   PORT=3100 pnpm local --no-open   then   LOCAL_E2E=1 PW_CHROMIUM_PATH=… pnpm test:e2e wiki-players --trace off
 */
test.skip(!process.env.LOCAL_E2E, "needs the local app on port 3100 (LOCAL_E2E=1)");

test("View as players hides a DM-only entry until Players know this is on", async ({ page }, info) => {
  const name = `Vell the quiet spy ${info.project.name} ${Date.now()}`;
  await page.goto("/worlds");
  await expect(page.getByRole("button", { name: /(Load|Reset) sample world/ })).toBeVisible();
  const sample = page.getByRole("link", { name: /Sample: The Saltmarch/ }).first();
  if (await sample.count()) await sample.click();
  else await page.getByRole("button", { name: "Load sample world" }).click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}/);
  const world = page.url().match(/\/w\/[0-9a-f-]{36}/)![0];

  // Capture an NPC from the Inbox. New entries start DM-only.
  await page.goto(`${world}/inbox`);
  await page.getByLabel("Your idea").fill(`${name}\nShe reports to the governor.`);
  await page.getByLabel("Save as").selectOption("npc");
  await page.getByRole("button", { name: "Save to Inbox" }).click();
  await expect(page.getByLabel("Your idea")).toHaveValue("");

  // The DM's wiki finds it.
  await page.goto(`${world}/lore?q=${encodeURIComponent(name)}`);
  await expect(page.getByRole("link", { name: new RegExp(name) }).first()).toBeVisible();

  // The players' view doesn't: the server leaves it out.
  await page.getByRole("switch", { name: "View as players" }).click();
  await expect(page.getByTestId("players-view")).toBeVisible();
  await expect(page.getByTestId("players-view")).not.toContainText(name);
  await expect(page.getByText("Nothing the players know matches")).toBeVisible();

  // Turn on "Players know this" on its page, and the players' view shows it.
  await page.goto(`${world}/lore?q=${encodeURIComponent(name)}`);
  await page.getByRole("link", { name: new RegExp(name) }).first().click();
  const know = page.getByRole("switch", { name: "Players know this" });
  await expect(know).toHaveAttribute("aria-checked", "false");
  await know.click();
  await expect(know).toHaveAttribute("aria-checked", "true");
  await page.goto(`${world}/lore?as=players&q=${encodeURIComponent(name)}`);
  await expect(page.getByTestId("players-view")).toContainText(name);
});
