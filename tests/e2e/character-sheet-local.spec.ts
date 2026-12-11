import { expect, test, type BrowserContext } from "@playwright/test";

/**
 * The full D&D 5e (2024) character sheet (card #493), against the no-sign-in local app with a seeded
 * player (seed: dm-tool/design/player-wiki/seed-player.mjs in project files):
 *   LOCAL_E2E=1 PLAYER_ID=<auth user id> PLAYER_CAMPAIGN=<campaign id> … playwright test character-sheet-local --workers=1
 * (one worker: laptop and phone edit the same character).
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

test("character page: build a 5e character, the math follows the rules, and it all saves", async ({ browser }, info) => {
  test.setTimeout(90_000);
  const ctx = await browser.newContext({ viewport: info.project.name === "phone" ? { width: 390, height: 844 } : { width: 1280, height: 900 } });
  await signInAsPlayer(ctx);
  const page = await ctx.newPage();
  await page.goto(`/play/${campaign}/character?build=1`);

  const build = page.getByRole("region", { name: "Build" });
  await build.getByLabel("Species").selectOption("dwarf");
  await build.getByLabel("Class", { exact: true }).selectOption("fighter");
  await build.getByLabel("Level", { exact: true }).selectOption("5");
  await build.getByLabel("Subclass").selectOption("champion");
  await build.getByLabel("Background").selectOption("soldier");
  const scores = { Strength: "16", Dexterity: "12", Constitution: "15", Intelligence: "8", Wisdom: "13", Charisma: "10" };
  for (const [name, v] of Object.entries(scores)) await page.getByLabel(`${name} score`).fill(v);
  // Hand-set numbers from the old quick stats are cleared so the math shows.
  const combat = page.getByRole("region", { name: "Combat" });
  const useMath = combat.getByRole("button", { name: /^Use / });
  while ((await useMath.count()) > 0) await useMath.first().click();
  await combat.getByLabel("Armor").selectOption("Chain Mail");
  await combat.getByLabel("Shield").check();

  // Fighter 5: proficiency +3, Str and Con saves, d10 hit dice, Dwarven Toughness, chain mail + shield.
  await expect(combat).toContainText("Chain Mail + shield");
  await expect(combat).toContainText("AC18Chain Mail + shield"); // 16 + 2
  await expect(combat).toContainText("/ 49"); // d10: 10+2, then 4 × (6+2), + 5 Dwarven Toughness
  await expect(combat).toContainText("5d10");
  const rail = page.getByRole("region", { name: "Abilities and saving throws" });
  await expect(rail).toContainText("Proficiency bonus +3");
  await expect(page.getByRole("button", { name: /^Athletics: proficient/ })).toBeVisible(); // Soldier skill
  await expect(page.getByRole("region", { name: "Features and traits" })).toContainText("Extra Attack");
  await expect(page.getByRole("region", { name: "Features and traits" })).toContainText("Improved Critical");

  await page.getByRole("region", { name: "Attacks" }).getByLabel("Add a weapon").selectOption("Longsword");
  await expect(page.getByRole("region", { name: "Attacks" })).toContainText("1d8 + 3 slashing");
  await page.getByRole("button", { name: "Save character" }).click();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);

  await page.reload();
  await expect(page.getByRole("region", { name: "Build" }).getByLabel("Class", { exact: true })).toHaveValue("fighter");
  await expect(page.getByLabel("Strength score")).toHaveValue("16");
  await expect(page.getByRole("region", { name: "Combat" })).toContainText("AC18Chain Mail + shield");
  await expect(page.getByRole("region", { name: "Attacks" })).toContainText("Longsword");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

  // The sheet (D&D Beyond layout, Carter Dec 10): the same numbers; notes, HP and conditions save live.
  await page.goto(`/play/${campaign}/character`);
  await page.getByRole("button", { name: "Long rest", exact: true }).click();
  await page.getByRole("button", { name: "Finish long rest" }).click();
  await expect(page.getByRole("region", { name: "Armor class" })).toContainText("18");
  await expect(page.getByRole("region", { name: "Hit points" })).toContainText("49");
  const actions = page.getByRole("region", { name: "Actions" });
  await expect(actions).toContainText("Longsword");
  await expect(actions).toContainText("Attacks per action: 2");
  await page.getByLabel("Amount").fill("7");
  await page.getByRole("button", { name: "Damage", exact: true }).click();
  await page.getByLabel("Add a condition").selectOption("Prone");
  const note = `Brass key fits the mill ${Date.now()}`;
  await expect(page.getByRole("region", { name: "Character" })).toContainText("Saved", { timeout: 10_000 });
  // Quick notes (cards #532, #557): Enter adds the note to the Journal.
  const notes = page.getByRole("region", { name: "Quick notes" });
  await notes.getByLabel("New quick note").fill(note);
  await notes.getByLabel("New quick note").press("Enter");
  await expect(notes).toContainText("Added to your Journal", { timeout: 10_000 });
  // It lands in the Journal (card #557: the sheet keeps a notepad, not a list).
  const journal = await ctx.newPage();
  await journal.goto(`/play/${campaign}/journal`);
  await expect(journal.getByText(note)).toBeVisible();
  await journal.close();
  await page.reload();
  await expect(page.getByRole("region", { name: "Hit points" }).getByLabel("42 of 49 hit points")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Prone" })).toBeVisible();
  await page.getByRole("button", { name: "Remove Prone" }).click();
  await expect(page.getByRole("region", { name: "Character" })).toContainText("Saved", { timeout: 10_000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await ctx.close();
});

test("my turn (card #496): the fighter's turn follows the sheet; HP and uses save to the character", async ({ browser }, info) => {
  test.setTimeout(90_000);
  const ctx = await browser.newContext({ viewport: info.project.name === "phone" ? { width: 390, height: 844 } : { width: 1280, height: 900 } });
  await signInAsPlayer(ctx);
  const page = await ctx.newPage();
  await page.goto(`/play/${campaign}/aids`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const action = page.getByRole("region", { name: "Action", exact: true });
  await action.getByRole("button", { name: "Attack", exact: true }).click();
  await expect(page.getByRole("region", { name: "Attack rule" })).toContainText("Longsword: +6 to hit, 1d8 + 3 slashing");
  await expect(page.getByRole("region", { name: "Attack rule" })).toContainText("you attack 2 times");
  await expect(page.getByRole("region", { name: "Bonus action" })).toContainText("Second Wind");
  // A fighter has no spells: no spell list, no slots.
  await expect(page.getByRole("region", { name: "Spells" })).toHaveCount(0);

  const hp = page.getByRole("region", { name: "Hit points" });
  // No rests on My turn (card #533): start from full HP by healing.
  await hp.getByLabel("Amount").fill("99");
  await hp.getByRole("button", { name: "Heal", exact: true }).click();
  await expect(hp.getByLabel("49 of 49 hit points")).toBeVisible();
  await hp.getByLabel("Amount").fill("10");
  await hp.getByRole("button", { name: "Damage", exact: true }).click();
  await expect(hp).toContainText("Saved");
  // Card #558: no Key features card; Action Surge is used from the Free box and spends its use.
  await expect(page.getByRole("region", { name: "Key features" })).toHaveCount(0);
  const turn = page.getByRole("region", { name: "This turn" });
  await page.getByRole("region", { name: "Free", exact: true }).getByRole("button", { name: /Action Surge/ }).click();
  await expect(turn.getByRole("region", { name: "Action Surge rule" })).toContainText("1 of 1 uses left");
  await turn.getByRole("button", { name: "Perform this action" }).click();
  await expect(turn.getByLabel("Action: 2 left", { exact: true })).toBeVisible();
  await expect(hp).toContainText("Saved");
  await page.waitForTimeout(400);

  await page.reload();
  await expect(hp.getByLabel("39 of 49 hit points")).toBeVisible();
  await page.getByRole("region", { name: "Free", exact: true }).getByRole("button", { name: /Action Surge/ }).click();
  await expect(turn.getByRole("region", { name: "Action Surge rule" })).toContainText("0 of 1 uses left");
  // Undo gives the use back to the character.
  await turn.getByRole("button", { name: "Undo Action Surge" }).click();
  await expect(turn.getByRole("region", { name: "Action Surge rule" })).toContainText("1 of 1 uses left");
  await hp.getByLabel("Amount").fill("10");
  await hp.getByRole("button", { name: "Heal", exact: true }).click();
  await expect(hp.getByLabel("49 of 49 hit points")).toBeVisible();
  await expect(hp).toContainText("Saved");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await ctx.close();
});
