import { expect, test, type Page } from "@playwright/test";

/** Plan tonight: open "Add another block" on its "From your shelf" tab (note #375). */
async function openShelf(page: Page) {
  await page.getByRole("button", { name: "Add another block" }).click();
  await page.getByRole("region", { name: "Add a block" }).getByRole("tab", { name: "From shelf" }).click();
  return page.getByRole("region", { name: "Your shelf" });
}

// Prep rework (Carter, Dec 7): 8 steps in three groups, one chunked bar, no checkboxes.
test("prep: plan tonight's blocks, see the strong start, develop one, add a spare", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  await expect(steps.getByRole("button")).toHaveCount(8);
  for (const g of ["Ready to play", "Build it", "Lock in"]) await expect(steps).toContainText(g);
  const progress = page.getByRole("progressbar", { name: "Steps ready" });
  const before = Number(await progress.getAttribute("aria-valuenow"));

  await steps.getByRole("button", { name: /^Plan tonight/ }).click();
  const shelf = await openShelf(page);
  await shelf.getByRole("searchbox", { name: "Find a block" }).fill("pell");
  await shelf.getByRole("button", { name: "Add Squeeze Old Pell" }).click();
  await shelf.getByRole("searchbox", { name: "Find a block" }).fill("");
  await shelf.getByLabel("Block type").selectOption("fight");
  await expect(shelf.getByRole("button", { name: /^Add / })).toHaveCount(2);
  await shelf.getByRole("button", { name: "Add Fire at the Drowned Eel" }).click();
  await shelf.getByLabel("Block type").selectOption("");
  await shelf.getByRole("button", { name: "Add Race the tide to Lanternrock" }).click();
  const tonight = page.getByRole("region", { name: "Tonight's blocks", exact: true });
  await tonight.getByRole("button", { name: "Move Fire at the Drowned Eel up" }).click();
  await expect(tonight.getByRole("listitem").first()).toContainText("Strong startFire at the Drowned Eel");
  await expect(steps.getByRole("button", { name: "Plan tonight, ready" })).toBeVisible();
  await expect(progress).toHaveAttribute("aria-valuenow", String(before + 1));

  // Next goes to the strong start, which is tonight's first block.
  await page.getByRole("button", { name: "Next: Strong start" }).click();
  await expect(page.getByRole("heading", { name: "Strong start", level: 3 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Opening block" })).toContainText("Fire at the Drowned Eel");

  await steps.getByRole("button", { name: /^Develop blocks/ }).click();
  const dev = page.getByRole("region", { name: "Develop Fire at the Drowned Eel" });
  // A fight block has 12 parts; its read-aloud and tension are already written.
  await expect(dev.getByLabel("2 of 12 parts done")).toBeVisible();
  await expect(dev.getByRole("heading", { name: "Where", level: 4 })).toBeVisible();
  await dev.getByRole("textbox", { name: "Arriving, Fire at the Drowned Eel" }).fill("The dock planks are hot underfoot; tar smoke, bells, a shutter banging.");
  await dev.getByRole("button", { name: "Next: What's going on →" }).click();
  await expect(dev.getByLabel("3 of 12 parts done")).toBeVisible();
  await dev.getByRole("button", { name: "Skip" }).click();
  await expect(dev).toContainText("Skipped for tonight.");
  await expect(dev.getByLabel("4 of 12 parts done")).toBeVisible();
  await steps.getByRole("button", { name: /^Spares/ }).click();
  const spare = page.getByRole("region", { name: "Add a spare" });
  await expect(spare.getByRole("button", { name: "Add Squeeze Old Pell" })).toHaveCount(0);
  await spare.getByRole("button", { name: "Add Ghouls rise in the nave" }).click();
  await expect(page.getByRole("region", { name: "Spare blocks", exact: true })).toContainText("Ghouls rise in the nave");
  await expect(steps.getByRole("button", { name: "Spares, ready" })).toBeVisible();
  await expect(progress).toHaveAttribute("aria-valuenow", String(before + 2));
});

test("prep: a note step has no checkboxes or fill-in shape; Done marks it ready and moves on", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  await steps.getByRole("button", { name: /^Look back/ }).click();
  await expect(page.getByRole("button", { name: "Put this shape in the box" })).toHaveCount(0);
  const add = page.getByLabel("Add a note to Look back");
  await add.fill("The harbormaster owes Tamsin a favor now");
  await add.press("Enter");
  await expect(page.getByRole("list", { name: "Look back notes" })).toContainText("The harbormaster owes Tamsin a favor now");
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page.getByRole("button", { name: "Done: The PCs" }).click();
  await expect(steps.getByRole("button", { name: "Look back, ready" })).toBeVisible();
  await expect(steps.locator("[aria-current=step]")).toHaveAccessibleName(/^The PCs/);
  await steps.getByRole("button", { name: "Look back, ready" }).click();
  await page.getByRole("button", { name: "Not done yet" }).click();
  await expect(steps.getByRole("button", { name: /^Look back, 0 of 1/ })).toBeVisible();
});

test("The PCs: pick who gets the spotlight, the kind of moment, and the block it goes in", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  // Put two blocks on tonight's list first, so the moment has somewhere to go.
  await steps.getByRole("button", { name: /^Plan tonight/ }).click();
  const shelf = await openShelf(page);
  await shelf.getByRole("button", { name: "Add Squeeze Old Pell" }).click();
  await shelf.getByRole("button", { name: "Add Ghouls rise in the nave" }).click();
  await steps.getByRole("button", { name: /^The PCs/ }).click();
  const who = page.getByRole("group", { name: "Who gets the spotlight tonight?" });
  await expect(who.getByRole("button", { name: /Rook/ })).toContainText("Waited longest");
  await expect(page.getByRole("textbox", { name: /^Add a note/ })).toHaveCount(0);
  await who.getByRole("button", { name: /Rook/ }).click();
  await expect(who.getByRole("button", { name: /Rook/ })).toHaveAttribute("aria-pressed", "true");
  const card = page.getByRole("region", { name: "Spotlight: Rook" });
  await card.getByLabel("Kind of moment").selectOption({ label: "A lore reveal about them" });
  await expect(card).toContainText("What do they learn about their past, people or power?");
  await card.getByRole("textbox", { name: "Rook: what happens" }).fill("Old Pell knew Rook's brother");
  await card.getByLabel("Put it in").selectOption({ label: "Squeeze Old Pell" });
  await expect(card.getByLabel("Put it in")).toHaveValue(/[0-9a-f-]{36}/);
  await who.getByRole("button", { name: /Rook/ }).click();
  await expect(card).toHaveCount(0);
});

test("World turn: tracked things move by Stays / +1 / +2, news attaches, Apply locks the list", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  await page.getByRole("navigation", { name: "Prep steps" }).getByRole("button", { name: /^World turn/ }).click();
  const list = page.getByRole("list", { name: "Tracked in your world" });
  await expect(list.getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Nothing moves yet" })).toBeDisabled();
  const guild = list.getByRole("group", { name: "The Tide Guild: how far it moves" });
  await guild.getByRole("button", { name: "+2" }).click();
  await expect(guild.getByRole("button", { name: "+2" })).toHaveAttribute("aria-pressed", "true");
  await list.getByRole("group", { name: "The Drowned King (front): how far it moves" }).getByRole("button", { name: "Next portent" }).click();
  await page.getByText("Something new happened…").click();
  await page.getByLabel("What happened").fill("The harbor chain is sold to the Guild");
  await page.getByLabel("It's about").selectOption({ label: "The Tide Guild" });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("list", { name: "New this week" })).toContainText("The harbor chain is sold to the Guild · The Tide Guild");
  await page.getByRole("button", { name: "Apply 3 changes to the world" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Applied" })).toBeVisible();
  await expect(guild.getByRole("button", { name: "+1" })).toBeDisabled();
});

test("Plan tonight: the session's length sets the slots, and the open slot recommends blocks with reasons", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  await page.getByRole("navigation", { name: "Prep steps" }).getByRole("button", { name: /^Plan tonight/ }).click();
  const tonight = page.getByRole("region", { name: "Tonight's blocks", exact: true });
  await expect(tonight).toContainText("2 h 35 m of play after recap and a break · 4 blocks fit");
  await expect(tonight.getByRole("listitem")).toHaveCount(4);
  await tonight.getByLabel("How long we play").selectOption("2");
  await expect(tonight).toContainText("1 h 50 m of play after recap · 3 blocks fit");
  await expect(tonight.getByRole("listitem")).toHaveCount(3);
  const ideas = tonight.getByRole("group", { name: "Recommended for this slot" });
  await expect(ideas.getByRole("button", { name: /^Add .* to this slot$/ })).toHaveCount(3);
  await expect(ideas).toContainText("Fits the Hook slot");
  await ideas.getByRole("button", { name: "Add Fire at the Drowned Eel to this slot" }).click();
  await expect(tonight.getByRole("listitem").first()).toContainText("Strong startFire at the Drowned Eel");
  await expect(tonight.getByRole("listitem").nth(1)).toContainText("Block 2 · Obstacle");
  await expect(ideas).toContainText("Fits the Obstacle slot");
});

test("prep: the reference for each step sits beside it on laptops and in a sheet on phones", async ({ page, isMobile }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  await page.getByRole("navigation", { name: "Prep steps" }).getByRole("button", { name: /^The PCs/ }).click();
  if (isMobile) {
    await page.getByRole("button", { name: "Reference", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Reference for this step" });
    await expect(sheet).toContainText("Mira");
  } else {
    const side = page.getByRole("complementary", { name: "For this step" });
    await expect(side).toBeVisible();
    await expect(side).toContainText("Mira");
    await expect(side).toBeInViewport();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("Strong start: three openings with all five answers and the 4 tests, then a read-aloud on the first block", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  await steps.getByRole("button", { name: /^Plan tonight/ }).click();
  await (await openShelf(page)).getByRole("button", { name: "Add Fire at the Drowned Eel" }).click();
  await steps.getByRole("button", { name: /^Strong start/ }).click();

  await page.getByRole("button", { name: "Pitch 3 openings" }).click();
  const pitches = page.getByRole("list", { name: "Openings" }).locator(":scope > li");
  await expect(pitches).toHaveCount(3);
  const bell = pitches.filter({ hasText: "The bell at the window" });
  for (const k of ["Where", "Happening", "Ties to", "First choice", "Senses"]) await expect(bell.getByText(k, { exact: true })).toBeVisible();
  await expect(bell.getByRole("list", { name: "Tests for The bell at the window" }).getByText(": passes")).toHaveCount(4);

  await bell.getByRole("button", { name: "Use this one" }).click();
  const mine = page.getByRole("region", { name: "Your strong start" });
  await expect(mine.getByRole("textbox", { name: "1. Where are they when it starts?" })).toHaveValue("The Drowned Eel's dock, as the boat ties up");
  await expect(mine.getByRole("list", { name: "Strong start tests" }).getByText(": passes")).toHaveCount(4);
  await mine.getByRole("textbox", { name: "4. What choice do they face in the first 2 minutes?" }).fill("");
  await mine.getByRole("textbox", { name: "5. What do they see, hear or smell?" }).click();
  await expect(mine.getByRole("list", { name: "Strong start tests" }).getByText(": passes")).toHaveCount(3);

  await mine.getByRole("button", { name: "Draft from the answers" }).click();
  await mine.getByRole("button", { name: /^Read aloud: second idea/ }).click();
  await expect(mine.getByRole("textbox", { name: "Read aloud, Fire at the Drowned Eel" })).toHaveValue(/second idea/);
});

test("Develop blocks: one part per screen, Look closer with DCs, rewards in any slot, AI on each part", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  await steps.getByRole("button", { name: /^Plan tonight/ }).click();
  const shelf = await openShelf(page);
  await shelf.getByRole("button", { name: "Add Squeeze Old Pell" }).click();
  await shelf.getByRole("button", { name: "Add Fire at the Drowned Eel" }).click();
  await steps.getByRole("button", { name: /^Develop blocks/ }).click();

  // Talk block: 11 parts (no Foes). Switch blocks from the dropdown.
  const pell = page.getByRole("region", { name: "Develop Squeeze Old Pell" });
  await expect(pell.getByLabel("1 of 11 parts done")).toBeVisible();
  await expect(pell.getByRole("list", { name: "Parts" }).getByRole("button")).toHaveCount(11);
  await page.getByLabel("Block to develop").selectOption({ label: "Block 2: Fire at the Drowned Eel (2/12)" });
  await expect(page.getByRole("region", { name: "Develop Fire at the Drowned Eel" })).toBeVisible();
  await page.getByLabel("Block to develop").selectOption({ label: "Strong start: Squeeze Old Pell (1/11)" });

  // Look closer: AI pick plus one typed with a check and DC.
  await pell.getByRole("button", { name: "Look closer, not done" }).click();
  await pell.getByRole("button", { name: "Suggest 3" }).click();
  await pell.getByRole("button", { name: /^Perception DC 13: Lamp oil/ }).click();
  const add = pell.getByRole("form", { name: "Add a detail" });
  await add.getByLabel("Check").selectOption("Investigation");
  await add.getByLabel("DC").fill("15");
  await add.getByLabel("What they find").fill("A sawn shutter bar");
  await add.getByRole("button", { name: "＋ Add a detail" }).click();
  const details = pell.getByRole("list", { name: "Details in Squeeze Old Pell" });
  await expect(details.getByRole("listitem")).toHaveCount(2);
  await expect(details).toContainText("Investigation DC 15A sawn shutter bar");
  await expect(pell.getByLabel("2 of 11 parts done")).toBeVisible();

  // People: two boxes on one screen.
  await pell.getByRole("button", { name: "Next: People →" }).click();
  await expect(pell.getByRole("textbox", { name: "Who's here, Squeeze Old Pell" })).toBeVisible();
  await expect(pell.getByRole("textbox", { name: "NPC lines, Squeeze Old Pell" })).toBeVisible();

  // Rewards: any number per slot.
  await pell.getByRole("button", { name: "Rewards, not done" }).click();
  const foes = pell.getByRole("region", { name: "On defeated foes" });
  await foes.getByRole("button", { name: "Suggest with AI" }).click();
  await foes.getByRole("button", { name: /^A brass lamp key/ }).click();
  await foes.getByRole("button", { name: /^25 gp/ }).click();
  const hidden = pell.getByRole("region", { name: "Hidden" });
  await hidden.getByLabel("Add a reward: Hidden").fill("Pell's stash: 40 gp under the net loft (Investigation DC 14)");
  await hidden.getByRole("button", { name: "Add" }).click();
  await expect(foes.getByRole("list", { name: "On defeated foes rewards" }).getByRole("listitem")).toHaveCount(2);
  await expect(hidden.getByRole("list", { name: "Hidden rewards" }).getByRole("listitem")).toHaveCount(1);
  await expect(pell.getByLabel("3 of 11 parts done")).toBeVisible();

  // The last part moves to the next block.
  await pell.getByRole("button", { name: "Handout or puzzle, not done" }).click();
  await pell.getByRole("button", { name: "Next block: Fire at the Drowned Eel →" }).click();
  await expect(page.getByRole("region", { name: "Develop Fire at the Drowned Eel" })).toBeVisible();
});

test("Develop blocks: a puzzle from a proven type, reskinned to the block, with its hint ladder", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  await steps.getByRole("button", { name: /^Plan tonight/ }).click();
  await (await openShelf(page)).getByRole("button", { name: "Add Squeeze Old Pell" }).click();
  await steps.getByRole("button", { name: /^Develop blocks/ }).click();
  const pell = page.getByRole("region", { name: "Develop Squeeze Old Pell" });
  await pell.getByRole("button", { name: "Handout or puzzle, not done" }).click();
  await pell.getByLabel("Puzzle or handout type").selectOption("sequence");
  await expect(pell).toContainText("Do things in the right order");
  // Hint ladder, cost, bypass and time cap come pre-filled.
  await expect(pell.getByLabel("Hint 1")).toHaveValue(/where they saw the order/);
  await expect(pell.getByLabel("Time cap")).toHaveValue("20 min");
  await pell.getByRole("button", { name: "Reskin for Squeeze Old Pell" }).click();
  await expect(pell.getByLabel("The puzzle as they find it")).toHaveValue(/Sequence puzzle, as the players meet it here for Squeeze Old Pell/);
  await expect(pell.getByLabel("Solution")).toHaveValue("Solution for Squeeze Old Pell.");
  // Nothing is on the block until Save (card #451).
  await expect(pell.getByRole("button", { name: "Handout or puzzle, not done" })).toBeVisible();

  // A handout type asks who wrote it and when it's revealed instead, and starts empty (card #451).
  await pell.getByLabel("Puzzle or handout type").selectOption("letter");
  await expect(pell.getByLabel("From")).toBeVisible();
  await expect(pell.getByLabel("Hint 1")).toHaveCount(0);
  await expect(pell.getByLabel("The handout's text")).toHaveValue("");
  await pell.getByLabel("The handout's text").fill("From: Captain Mira\nMeet me at the docks.");
  // Switching back brings the sequence back, AI text and all; the letter keeps its own draft.
  await pell.getByLabel("Puzzle or handout type").selectOption("sequence");
  await expect(pell.getByLabel("The puzzle as they find it")).toHaveValue(/Sequence puzzle, as the players meet it here/);
  await expect(pell.getByLabel("Solution")).toHaveValue("Solution for Squeeze Old Pell.");
  await expect(pell.getByLabel("Puzzle or handout type").locator("option:checked")).toHaveText("Sequence");
  await expect(pell.getByLabel("Puzzle or handout type").locator('option[value="letter"]')).toHaveText("Letter · draft");

  // Save puts it on the block and empties the editor for the next one.
  await pell.getByRole("button", { name: "Save to this block" }).click();
  const saved = pell.getByRole("list", { name: "Saved handouts and puzzles" });
  await expect(saved.getByRole("listitem")).toHaveCount(1);
  await expect(saved).toContainText("Puzzle · Sequence");
  await expect(pell.getByLabel("The puzzle as they find it")).toHaveValue("");
  await expect(pell.getByRole("button", { name: "Handout or puzzle, done" })).toBeVisible();

  // The letter's draft survives leaving the part and coming back.
  await pell.getByRole("button", { name: /^Rewards/ }).click();
  await pell.getByRole("button", { name: /^Handout or puzzle/ }).click();
  await pell.getByLabel("Puzzle or handout type").selectOption("letter");
  await expect(pell.getByLabel("The handout's text")).toHaveValue("From: Captain Mira\nMeet me at the docks.");
  await pell.getByRole("button", { name: "Save and add another" }).click();
  await expect(saved.getByRole("listitem")).toHaveCount(2);
  await expect(saved.getByRole("listitem").nth(1)).toContainText("Handout · Letter");

  // Edit a saved one in place, then remove the other.
  await saved.getByRole("button", { name: "Edit handout 2" }).click();
  await expect(pell.getByLabel("The handout's text")).toHaveValue("From: Captain Mira\nMeet me at the docks.");
  await pell.getByRole("textbox", { name: "From", exact: true }).fill("Mira, to her brother");
  await pell.getByRole("button", { name: "Done editing" }).click();
  await saved.getByRole("button", { name: "Remove handout 1" }).click();
  await expect(saved.getByRole("listitem")).toHaveCount(1);
  await saved.getByRole("button", { name: "Edit handout 1" }).click();
  await expect(pell.getByRole("textbox", { name: "From", exact: true })).toHaveValue("Mira, to her brother");
});

test("Plan tonight: Add another block opens here, the AI makes one, or build it step by step (note #375)", async ({ page, isMobile }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  await steps.getByRole("button", { name: /^Plan tonight/ }).click();
  await expect(page.getByRole("link", { name: "New block" })).toHaveCount(0);
  const tonight = page.getByRole("region", { name: "Tonight's blocks", exact: true });

  // The AI pitches three for the open slot; Use this one puts it on tonight's list.
  await page.getByRole("button", { name: "Add another block" }).click();
  const add = page.getByRole("region", { name: "Add a block" });
  await expect(add).toContainText("For the strong start");
  // The campaign reference stays beside it on a laptop.
  if (!isMobile) await expect(page.getByRole("complementary", { name: "For this step" })).toBeVisible();
  await add.getByRole("button", { name: "Pitch 3 blocks" }).click();
  const ideas = add.getByRole("list", { name: "Block ideas" });
  await expect(ideas.getByRole("listitem")).toHaveCount(3);
  await expect(ideas.getByRole("listitem", { name: "The governor's bargain" })).toContainText("Talk · Bargain");
  // A pitch can be changed before it's used (card #426).
  await ideas.getByRole("button", { name: "Edit The governor's bargain before using it" }).click();
  await ideas.getByLabel("Name of The governor's bargain").fill("The governor's last bargain");
  await ideas.getByRole("button", { name: "Use The governor's bargain" }).click();
  await expect(tonight.getByRole("listitem").first()).toContainText("The governor's last bargain");
  await expect(add).toHaveCount(0);

  // Build it here: the full new-block flow, inline, and the block joins tonight.
  await page.getByRole("button", { name: "Add another block" }).click();
  await add.getByRole("tab", { name: "Build it" }).click();
  const flow = add.getByRole("region", { name: "Make a block" });
  await flow.getByLabel("Type to find a block type").fill("tal");
  await flow.getByRole("button", { name: /^Talk/ }).click();
  await flow.getByRole("button", { name: /^Interrogate/ }).click();
  await flow.getByRole("button", { name: /^Reveal/ }).click();
  await flow.getByLabel("Name").fill("Grill the lamplighter");
  await flow.getByLabel("What they know").fill("Who paid for the oil");
  await flow.getByLabel("Tension", { exact: true }).fill("The lamplighter's ship sails at dawn");
  await flow.getByRole("button", { name: "Save block" }).click();
  await expect(tonight.getByRole("listitem").nth(1)).toContainText("Grill the lamplighter");
  await expect(page).toHaveURL(/\/dev\/m1\/prep/);

  // What was typed in Build it shows in Develop blocks at once.
  await steps.getByRole("button", { name: /^Develop blocks/ }).click();
  const pick = page.getByLabel("Block to develop");
  await pick.selectOption((await pick.locator("option", { hasText: "Grill the lamplighter" }).getAttribute("value"))!);
  const grill = page.getByRole("region", { name: "Develop Grill the lamplighter" });
  await grill.getByRole("button", { name: /^Tension, done/ }).click();
  await expect(grill.getByRole("textbox").first()).toHaveValue("The lamplighter's ship sails at dawn");
});

test("Prep steps: every step name reads in full and the groups line up (note #373)", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "Step names show from tablet width up.");
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  const cut = await steps.locator("button span.text-xs").evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
  expect(cut).toEqual([]);
  const tops = await steps.locator(":scope > ol > li").evaluateAll((els) => els.map((e) => Math.round(e.querySelector("ol")!.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
});

// Review cards link straight to a step (Carter, Dec 8): …#step=<key> opens it.
test("a #step= link opens that prep step", async ({ page }) => {
  await page.goto("/dev/m1/prep#step=deepen", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  await expect(steps.locator("[aria-current=step]")).toHaveAccessibleName(/^Develop blocks/);
  await page.evaluate(() => (window.location.hash = "step=blocks"));
  await expect(steps.locator("[aria-current=step]")).toHaveAccessibleName(/^Plan tonight/);
});

// Note #455: every clock slice shows, and a move shows before Apply.
test("World turn: clocks show their slices and what +1 / +2 will fill", async ({ page }) => {
  await page.goto("/dev/m1/prep#step=world_turn", { waitUntil: "networkidle" });
  const list = page.getByRole("list", { name: "Tracked in your world" });
  await expect(page.getByText("Each slice of a clock is one step.")).toBeVisible();
  const guild = list.getByRole("listitem").filter({ hasText: "The Tide Guild" });
  const before = await guild.getByRole("img").getAttribute("aria-label");
  const m = before!.match(/(\d+) of (\d+)/)!;
  const [filled, total] = [Number(m[1]), Number(m[2])];
  await expect(guild.getByRole("img").locator("path")).toHaveCount(total);
  const plus = guild.getByRole("button", { name: "+1" });
  await expect(plus).toHaveAttribute("title", `Fills 1 slice: ${filled}/${total} → ${filled + 1}/${total}`);
  await plus.click();
  await expect(guild).toContainText(`${filled}/${total} → ${filled + 1}/${total}`);
  await expect(guild.getByRole("img")).toHaveAttribute("aria-label", `The Tide Guild: ${filled} of ${total}, moving to ${filled + 1}`);
  await expect(list.getByRole("group", { name: "The Drowned King (front): how far it moves" }).getByRole("button", { name: "Next portent" })).toHaveAttribute("title", /^Fills the next slice/);
});

// Note #401: AI beside the question, ideas stay after a pick, Save for later.
test("The PCs: 3 ideas sit beside the question, stay listed after a pick, and save for later", async ({ page }) => {
  await page.goto("/dev/m1/prep#step=characters", { waitUntil: "networkidle" });
  await page.getByRole("group", { name: "Who gets the spotlight tonight?" }).getByRole("button", { name: /Rook/ }).click();
  const card = page.getByRole("region", { name: "Spotlight: Rook" });
  const ask = card.getByRole("button", { name: "3 ideas for Rook" });
  const box = card.getByRole("textbox", { name: "Rook: what happens" });
  const [a, b] = [await ask.boundingBox(), await box.boundingBox()];
  expect(a!.y + a!.height).toBeLessThanOrEqual(b!.y + 2);
  await ask.click();
  const ideas = card.getByRole("group", { name: "AI suggestions" });
  const opts = ideas.getByRole("button", { pressed: false }).filter({ hasText: "idea for Rook" });
  await expect(opts).toHaveCount(3);
  await opts.first().click();
  await expect(box).toHaveValue(/first idea for Rook/);
  await expect(ideas.getByRole("button", { pressed: true })).toContainText("✓ In use");
  await expect(ideas.getByRole("button", { name: /idea for Rook/ })).toHaveCount(3);
  await ideas.getByRole("button", { name: /second idea for Rook/ }).click();
  await expect(box).toHaveValue(/second idea for Rook/);
  await ideas.getByRole("button", { name: "Save for later" }).nth(2).click();
  await expect(ideas.getByRole("button", { name: "✓ In your Inbox" })).toHaveCount(1);
});

// Note #399: edit or set aside what you added; plan every reward at once.
test("Develop blocks: edit and set aside added lines, and plan every reward for the block", async ({ page }) => {
  await page.goto("/dev/m1/prep#step=blocks", { waitUntil: "networkidle" });
  const shelf = await openShelf(page);
  await shelf.getByRole("button", { name: "Add Squeeze Old Pell" }).click();
  await page.getByRole("navigation", { name: "Prep steps" }).getByRole("button", { name: /^Develop blocks/ }).click();
  const pell = page.getByRole("region", { name: "Develop Squeeze Old Pell" });
  await pell.getByRole("button", { name: "Look closer, not done" }).click();
  await pell.getByRole("button", { name: "Suggest 3" }).click();
  await pell.getByRole("button", { name: /^Perception DC 13: Lamp oil/ }).click();
  await pell.getByRole("button", { name: /^Investigation DC 15: The shutter/ }).click();
  const details = pell.getByRole("list", { name: "Details in Squeeze Old Pell" });
  await details.getByRole("button", { name: /^Edit: Perception/ }).click();
  await details.getByRole("textbox").fill("Perception DC 12: Lamp oil on the stair, still warm");
  await details.getByRole("button", { name: "Save" }).click();
  await expect(details).toContainText("Perception DC 12Lamp oil on the stair, still warm");
  await details.getByRole("button", { name: /^Set aside: Investigation/ }).click();
  await expect(details.getByRole("listitem")).toHaveCount(1);
  await pell.getByText("Set aside (1)").click();
  await pell.getByRole("button", { name: /^Put back: Investigation/ }).click();
  await expect(details.getByRole("listitem")).toHaveCount(2);

  await pell.getByRole("button", { name: "Rewards, not done" }).click();
  await pell.getByRole("button", { name: "Plan every reward" }).click();
  const planned = pell.getByRole("group", { name: "Planned rewards" });
  await expect(planned).toContainText("Found: in the back room");
  await expect(planned).toContainText("Else: on the harbor master");
  await planned.getByRole("button", { name: "Add all" }).click();
  const hidden = pell.getByRole("list", { name: "Hidden rewards" });
  await expect(hidden).toContainText("Hidden prize from Squeeze Old Pell");
  await hidden.getByRole("button", { name: /^Set aside/ }).click();
  await expect(pell.getByRole("region", { name: "Hidden" }).getByText("Set aside (1)")).toBeVisible();
});

test("Develop blocks: an NPC card on the People part lands on the block (card #451)", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  await steps.getByRole("button", { name: /^Plan tonight/ }).click();
  await (await openShelf(page)).getByRole("button", { name: "Add Squeeze Old Pell" }).click();
  await steps.getByRole("button", { name: /^Develop blocks/ }).click();
  // No card maker floating under the block any more.
  await expect(page.getByRole("region", { name: "Build an NPC card" })).toHaveCount(0);
  const pell = page.getByRole("region", { name: "Develop Squeeze Old Pell" });
  await expect(pell.getByRole("region", { name: "Make an NPC card" })).toHaveCount(0);
  await pell.getByRole("button", { name: /^People, / }).click();
  await expect(pell).toContainText("An NPC card is a cheat sheet for playing one person tonight");
  const card = pell.getByRole("region", { name: "Make an NPC card" });
  await card.getByRole("button", { name: /^NPC:/ }).click();
  const list = card.getByRole("listbox", { name: "NPC" });
  await expect(list).toContainText("Suggested for this session");
  await list.getByRole("option", { name: /Ysolde Varn/ }).click();
  await expect(card.getByRole("textbox", { name: "What they want", exact: true })).toHaveValue("The ledger back before the Guild sees it");
  await card.getByRole("button", { name: "Fill with AI" }).click();
  await expect(card.getByRole("textbox", { name: "They say yes if", exact: true })).toHaveValue("you bring proof against the Guild");
  await card.getByRole("textbox", { name: "Opening line", exact: true }).fill('"Shut the door."');
  await card.getByRole("button", { name: "Save card to this block" }).click();
  await expect(card.getByRole("status")).toContainText("Saved to this block: Ysolde Varn");
  await expect(pell.getByRole("textbox", { name: "Who's here, Squeeze Old Pell" })).toContainText("Ysolde Varn");
  await expect(pell.getByRole("textbox", { name: "Who's here, Squeeze Old Pell" })).toContainText("yes if you bring proof against the Guild");
  await expect(pell.getByRole("textbox", { name: "NPC lines, Squeeze Old Pell" })).toContainText('Ysolde Varn: "Shut the door."');
  await expect(pell.getByRole("button", { name: "People, done" })).toBeVisible();
});

// Usage test pick (Dec 10): Rehearse aloud shows tonight's lines, ready to say, with a tick each.
test("Rehearse aloud lists tonight's read-alouds and NPC lines to say out loud", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  await steps.getByRole("button", { name: /^Plan tonight/ }).click();
  const shelf = await openShelf(page);
  await shelf.getByRole("searchbox", { name: "Find a block" }).fill("pell");
  await shelf.getByRole("button", { name: "Add Squeeze Old Pell" }).click();
  await steps.getByRole("button", { name: /^Develop blocks/ }).click();
  const pell = page.getByRole("region", { name: "Develop Squeeze Old Pell" });
  await pell.getByRole("button", { name: /^People, / }).click();
  await pell.getByRole("textbox", { name: "NPC lines, Squeeze Old Pell" }).fill('Old Pell: "Tide waits for no one."\nOld Pell: "Pay first."');
  await steps.getByRole("button", { name: /^Rehearse aloud/ }).click();
  const lines = page.getByRole("region", { name: "Lines to say out loud" });
  await expect(lines.getByText(/^NPC line · Squeeze Old Pell/).first()).toBeVisible();
  await expect(lines).toContainText("Tide waits for no one.");
  const n = await lines.getByRole("listitem").count();
  expect(n).toBeGreaterThanOrEqual(2);
  await lines.getByRole("button", { name: "I said it" }).first().click();
  await expect(lines).toContainText(`1 of ${n} said`);
  await expect(lines.getByRole("button", { name: /^Make it easier to say/ }).first()).toBeVisible();
});
