import { expect, test, type Page } from "@playwright/test";

/**
 * Combat on the battle map (Carter's picks on card #501, Dec 10): a prepped encounter dropped on
 * the map, lettered tokens, a difficulty line, HP and conditions in the turn order, and the TV
 * showing wounds as blood (never HP numbers) plus turn order flags.
 */
async function sampleWorld(page: Page) {
  await page.goto("/worlds");
  await expect(page.getByRole("button", { name: /(Load|Reset) sample world/ })).toBeVisible();
  const sample = page.getByRole("link", { name: /Sample: The Saltmarch/ }).first();
  if (await sample.count()) await sample.click();
  else await page.getByRole("button", { name: "Load sample world" }).click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}/);
}

test("a prepped encounter fights on the map; the TV shows blood and turn flags, not HP", async ({ page, context }) => {
  await sampleWorld(page);
  const tv = await context.newPage();
  await tv.goto("/tv");
  await page.bringToFront();
  await page.goto("/sample/map/sunken-chapel-nave");
  await expect(page.getByRole("application", { name: "Battle map" })).toBeVisible();

  // A run that stopped midway may have left a fight and its tokens behind.
  const fightPanel = page.getByRole("region", { name: "Fight" });
  if (await fightPanel.getByRole("button", { name: "End fight" }).isVisible()) {
    await fightPanel.getByRole("button", { name: "End fight" }).click();
    await fightPanel.getByRole("button", { name: "Yes, end fight" }).click();
  }
  for (const name of await page.locator("[data-token]").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? ""))) {
    if (!/Brine Ghoul [A-Z]|Mire eel/.test(name)) continue;
    await page.getByRole("img", { name, exact: true }).click();
    await page.keyboard.press("Delete");
  }

  await page.getByRole("button", { name: "Reveal all" }).click();
  await page.getByLabel("Show this map on the TV").check();

  // From your prep: the chapel ambush brings two lettered Brine Ghouls.
  await page.getByRole("button", { name: "+ Creatures" }).first().click();
  const drawer = page.getByRole("region", { name: "Add creatures" });
  await expect(drawer.getByLabel("Prepped encounter")).toBeVisible();
  await drawer.getByLabel("Prepped encounter").selectOption({ label: "Ghouls in the nave" });
  await drawer.getByRole("button", { name: /^Add encounter/ }).click();
  await expect(page.locator('[data-token] [data-letter="B"]')).toBeAttached();
  const turnOrder = page.getByRole("list", { name: "Turn order" }).first();
  await expect(turnOrder).toContainText("Brine Ghoul A");
  await expect(turnOrder).toContainText("Brine Ghoul B");
  // The party joins with the first foes (card #545), so PCs take turns too.
  await expect(turnOrder).toContainText("Brannoc");
  await expect(page.getByLabel("Difficulty")).toContainText("XP");

  await fightPanel.getByRole("button", { name: /Roll initiative|Start fight/ }).first().click();
  if (await fightPanel.getByRole("button", { name: "Start fight" }).isVisible()) await fightPanel.getByRole("button", { name: "Start fight" }).click();
  // Rounds count up with time passed (6 seconds a round).
  await expect(fightPanel.getByLabel("Round")).toContainText("Round 1");

  // Hurt Ghoul A to about a third: bloodied look on the TV, no numbers.
  await page.getByRole("button", { name: /^Brine Ghoul A HP/ }).click();
  const hp = page.getByRole("dialog", { name: /Brine Ghoul A HP/ });
  const max = Number((await page.getByRole("button", { name: /^Brine Ghoul A HP/ }).getAttribute("aria-label"))!.match(/of (\d+)/)![1]);
  await hp.getByLabel("Amount").fill(String(Math.ceil(max * 0.6)));
  await hp.getByRole("button", { name: "− Damage" }).click();
  // Damage closes the flyout; open it again for a condition.
  await expect(hp).toBeHidden();
  await page.getByRole("button", { name: /^Brine Ghoul A HP/ }).click();
  await hp.getByLabel("Add a condition").selectOption("Prone");
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-token][aria-label^="Token Brine Ghoul A"] [data-blood]')).toHaveAttribute("data-blood", "3");

  await tv.bringToFront();
  const tvGhoul = tv.locator('svg[aria-label="Battle map"] g[aria-label="Brine Ghoul A"]');
  await expect.poll(() => tvGhoul.locator("[data-blood]").getAttribute("data-blood").catch(() => null)).toBe("3");
  await expect(tvGhoul.locator("[data-conditions]")).toHaveAttribute("data-conditions", "Prone");
  await expect(tvGhoul.locator("[data-letter]")).toHaveAttribute("data-letter", "A");
  await expect(tv.getByRole("list", { name: "Turn order" })).toContainText("Brine Ghoul B");
  // No HP numbers anywhere on the TV.
  await expect(tv.locator("main")).not.toContainText(`/${max}`);
  await tv.screenshot({ path: `test-results/fight-tv-${test.info().project.name}.png` });

  await page.bringToFront();
  await page.screenshot({ path: `test-results/fight-dm-${test.info().project.name}.png` });
  await fightPanel.getByRole("button", { name: "End fight" }).click();
  await fightPanel.getByRole("button", { name: "Yes, end fight" }).click();
});
