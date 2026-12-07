import { expect, test } from "@playwright/test";

// M1 screens on sample data (no database): the real components with in-memory actions.
// Signed-in flows against Supabase run in worlds.spec.ts when E2E credentials exist.

test("cockpit: damage, conditions, next turn and the off-script button", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  const tab = page.getByRole("button", { name: "Combat", exact: true });
  if (await tab.isVisible()) await tab.click();

  await expect(page.getByText("Mira's turn")).toBeVisible();
  const hp = page.getByLabel("Damage or heal Goblin Warrior 1");
  await hp.fill("-7");
  await hp.press("Enter");
  await expect(page.getByText("3/10")).toBeVisible();
  await hp.fill("+2");
  await hp.press("Enter");
  await expect(page.getByText("5/10")).toBeVisible();

  // Mira concentrates on Hex: damage asks for a DC 10 Constitution save.
  const mira = page.getByLabel("Damage or heal Mira");
  await mira.fill("4");
  await mira.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "DC 10" })).toBeVisible();
  await page.getByRole("button", { name: "Kept it" }).click();

  await page.getByRole("button", { name: /Next turn/ }).click();
  await expect(page.getByText("Goblin Warrior 1's turn")).toBeVisible();
  // Frightened (1 round, ends at end of Mira's turn) has expired.
  await expect(page.getByRole("button", { name: /Frightened/ })).toHaveCount(0);

  // Carter rolls physical dice: the cockpit has no dice roller.
  const tools = page.getByRole("button", { name: "Tools" });
  if (await tools.isVisible()) await tools.click();
  await expect(page.getByLabel("Dice formula")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Dice" })).toHaveCount(0);

  await page.getByRole("button", { name: "Off-script!" }).click();
  await page.getByRole("button", { name: "NPC", exact: true }).click();
  await expect(page.getByText(/wants /)).toBeVisible();
  await page.getByRole("button", { name: "Make it canon" }).click();
  await expect(page.getByRole("status").filter({ hasText: "saved as an NPC" })).toBeVisible();
});

test("cockpit: pin a stat block from search; its numbers are plain text, not roll buttons", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  await page.getByRole("navigation", { name: "Cockpit panes" }).getByRole("button", { name: "Lore" }).click();
  await page.getByLabel("Search lore and rules").fill("goblin");
  await page.getByRole("button", { name: /Goblin Warrior/ }).first().click();
  const block = page.getByRole("article", { name: "Goblin Warrior stat block" });
  await expect(block).toContainText("AC 15");
  await expect(block).toContainText("+4");
  await expect(block.getByRole("button", { name: "+4" })).toHaveCount(0);
});

test("Ctrl+K finds lore by alias and doesn't offer dice rolls", async ({ page, isMobile }) => {
  await page.goto("/dev/m1/lore");
  // Retry until hydrated: a key press before React attaches its listener does nothing.
  await expect(async () => {
    if (isMobile) await page.getByRole("button", { name: "Search" }).click();
    else await page.keyboard.press("Control+k");
    await expect(page.getByLabel("Search", { exact: true })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByLabel("Search", { exact: true }).fill("grey lady");
  await expect(page.getByRole("listbox", { name: "Results" }).getByRole("option").first()).toContainText("Ysolde Varn");
  await page.getByLabel("Search", { exact: true }).fill("1d20+5");
  await expect(page.getByRole("button", { name: "Roll 1d20+5" })).toHaveCount(0);
});

test("@-mention autocomplete links an entity in notes", async ({ page }) => {
  await page.goto("/dev/m1/form");
  const notes = page.getByLabel("Notes", { exact: true });
  await notes.click();
  await notes.press("End");
  await notes.pressSequentially(" Ask @bra");
  await page.getByRole("option", { name: /Brann Kettle/ }).click();
  // The box shows only the name (#181); the saved text keeps the link.
  await expect(notes).toHaveValue(/Ask Brann Kettle $/);
  await expect(notes).not.toHaveValue(/@\[/);
  await expect(page.locator('input[type=hidden][name="md"]')).toHaveValue(/@\[Brann Kettle\]\(00000000-0000-4000-8000-000000000011\)/);
});

test("prep sheet: add an item and tick it", async ({ page }) => {
  await page.goto("/dev/m1/prep");
  await expect(page.getByText("Unrevealed secrets (3)")).toBeVisible();
  await page.getByRole("navigation", { name: "Prep steps" }).getByRole("button", { name: "World turn" }).click();
  const add = page.getByLabel("Add to World turn");
  await add.fill("The mill at low tide, ash floating on the water");
  await add.press("Enter");
  const box = page.getByLabel("Ready: The mill at low tide, ash floating on the water");
  await box.check();
  await expect(box).toBeChecked();
});

test("prep steps: three passes with time budgets; Good enough moves on and progress counts ready steps", async ({ page }) => {
  await page.goto("/dev/m1/prep");
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  // 9 pass steps, plus the 3 old-checklist steps the sample still has items in.
  await expect(steps.getByRole("button")).toHaveCount(12);
  await expect(steps.getByRole("group", { name: "Pass 1 · Ready to play" })).toContainText("~20m");
  await expect(steps.getByRole("group", { name: "Pass 2 · Deepen" }).getByRole("button")).toHaveCount(3);
  await expect(steps.getByRole("group", { name: "Pass 3 · Lock in" }).getByRole("button")).toHaveCount(2);
  await expect(steps.getByRole("group", { name: "Other notes" }).getByRole("button", { name: "Strong start, ready" })).toBeVisible();
  // Opens on the first step that isn't ready: Look back, seeded from last session's notes.
  const editor = page.getByRole("region", { name: "Look back" });
  await expect(editor).toContainText("Pass 1 · Ready to play · 4 minutes");
  await expect(editor.getByRole("checkbox", { name: /Tamsin pickpocketed/ })).toBeVisible();
  await expect(steps.locator("[aria-current=step]")).toContainText("Look back");
  await expect(page.getByRole("progressbar", { name: "Steps ready" })).toHaveAttribute("aria-valuenow", "1");
  await steps.getByRole("button", { name: "Strong start, ready" }).click();
  await expect(page.getByRole("region", { name: "Strong start" })).toContainText("Other notes");
  await page.getByRole("button", { name: "Good enough, next: Situations" }).click();
  const scenes = page.getByRole("region", { name: "Situations" });
  await expect(scenes).toContainText("can become a block");
  for (const box of await scenes.getByRole("checkbox").all()) if (!(await box.isChecked())) await box.check();
  await expect(steps.getByRole("button", { name: "Situations, ready" })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Steps ready" })).toHaveAttribute("aria-valuenow", "2");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("region", { name: "Strong start" })).toBeVisible();
});

test("prep steps: NPC template fills the add box; picking blocks shows the idea shelf and links to the Inbox", async ({ page }) => {
  await page.goto("/dev/m1/prep");
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  await steps.getByRole("button", { name: "NPC cards" }).click();
  const shape = page.getByRole("group", { name: "Fill-in shape" });
  await expect(shape).toContainText("Not sure what to write?");
  await shape.getByRole("button", { name: "Put this shape in the box" }).click();
  await expect(page.getByLabel("Add to NPC cards")).toHaveValue(/Wants: .*Opening line/);
  await expect(shape).toContainText("Replace each");
  await steps.getByRole("button", { name: "Pick tonight's blocks" }).click();
  await expect(page.getByRole("link", { name: "Open your Inbox" })).toHaveAttribute("href", /\/inbox$/);
  const shelf = page.getByRole("region", { name: /On your idea shelf/ });
  await expect(shelf.getByRole("listitem").first()).toContainText("parked");
  await expect(shelf).toContainText("request from Jo");
});

test("prep timer sits above the steps, so it's on screen at every width", async ({ page }) => {
  await page.goto("/dev/m1/prep");
  const start = page.getByRole("group", { name: "Prep timer" }).getByRole("button", { name: "Start prep timer" });
  await expect(start).toBeInViewport();
  const nav = await page.getByRole("navigation", { name: "Prep steps" }).boundingBox();
  expect((await start.boundingBox())!.y).toBeLessThan(nav!.y);
});

test("cockpit: reveal a secret to chosen PCs and advance the in-world clock", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  const tools = page.getByRole("navigation", { name: "Cockpit panes" }).getByRole("button", { name: "Tools" });
  if (!(await page.getByRole("complementary", { name: "Quick tools" }).isVisible())) await tools.click();
  const clock = page.getByRole("group", { name: "In-world clock" });
  await expect(clock).toContainText("Day 3 15:40 afternoon");
  await clock.getByRole("button", { name: "+1 hour" }).click();
  await expect(clock).toContainText("Day 3 16:40");
  await clock.getByRole("button", { name: "+8 h rest" }).click();
  await expect(clock).toContainText("Day 4 00:40 night");

  const agenda = page.getByRole("button", { name: "Agenda", exact: true });
  if (await agenda.isVisible()) await agenda.click();
  const secret = page.locator("div").filter({ hasText: /^Ysolde set the fire/ }).first();
  await secret.getByRole("button", { name: "Revealed…" }).click();
  await secret.getByText("Rook").click();
  await secret.getByText("Mira").click();
  await secret.getByRole("button", { name: "Reveal to Rook and Mira" }).click();
  const notes = page.getByRole("button", { name: "Notes", exact: true });
  if (await notes.isVisible()) await notes.click();
  else await page.getByRole("tab", { name: /Notes/ }).click();
  const line = page.getByText(/Revealed to/).last();
  await expect(line.getByRole("link", { name: "Rook", exact: true })).toBeVisible();
  await expect(line.getByRole("link", { name: "Mira", exact: true })).toBeVisible();
  await expect(line.getByRole("link", { name: "Tamsin" })).toHaveCount(0);
});

test("prep timer starts, counts and pauses", async ({ page }) => {
  await page.goto("/dev/m1/prep");
  const timer = page.getByRole("group", { name: "Prep timer" });
  await timer.getByRole("button", { name: "Start prep timer" }).click();
  // Counts by the minute (#110): no seconds ticking, 70 minutes for all three passes.
  await expect(timer).toContainText("0 min of 70");
  // No pace line at 0 minutes, so a jump to a later step doesn't read as "ahead".
  await expect(page.getByRole("status", { name: "Prep pace" })).toHaveCount(0);
  await expect(timer).not.toContainText(":");
  await timer.getByRole("button", { name: "Pause prep" }).click();
  await expect(timer.getByRole("button", { name: "Resume prep" })).toBeVisible();
});

test("entity page: mention preview card, tag colors and an embedded stat block", async ({ page, isMobile }) => {
  await page.goto("/dev/m1/entity");
  const mention = page.getByRole("link", { name: "The Drowned Eel" }).first();
  if (!isMobile) {
    await mention.hover();
    await expect(page.getByRole("tooltip").filter({ hasText: "Low-ceilinged tavern" })).toBeVisible();
  }
  const tag = page.getByRole("link", { name: "#duskport" });
  await expect(tag).toHaveClass(/tag-c\d/);
  await expect(page.getByRole("article", { name: "Goblin Warrior stat block" })).toContainText("AC 15");
});

test("entity page: Library mentions and spell and item embeds (T-12.10)", async ({ page, isMobile }) => {
  await page.goto("/dev/m1/entity");
  const lance = page.getByRole("link", { name: "Ember Lance" });
  await expect(lance).toHaveAttribute("href", /^\/library\/e\//);
  if (!isMobile) {
    await lance.hover();
    await expect(page.getByRole("tooltip").filter({ hasText: "Level 2 Evocation" })).toBeVisible();
  }
  await expect(page.getByRole("region", { name: "Spell: Ember Lance" })).toContainText("V, S, M (a sliver of charcoal)");
  await expect(page.getByRole("region", { name: "Magic item: Lantern of Quiet Stars" })).toContainText("Wondrous Item, Rare (requires attunement)");
});

test("inbox: merge into an entry", async ({ page }) => {
  await page.goto("/dev/m1/inbox");
  await page.getByText("Merge into an entry…").first().click();
  await expect(page.getByRole("combobox", { name: "Merge into" }).first()).toBeVisible();
});

test("inbox: capture with a source, develop, and give an idea one home", async ({ page }) => {
  await page.goto("/dev/m1/inbox");
  await expect(page.getByRole("combobox", { name: "Where it came from" })).toBeVisible();
  const line = page.getByRole("listitem").filter({ hasText: "graffiti on the docks" });
  await expect(line).toContainText("Request from Jo");
  await expect(line).toContainText("Dockhands loyal to Quell");
  await expect(page.getByRole("listitem").filter({ hasText: "A rival crew" })).toContainText("Parked");
  await line.getByText("Develop it…").click();
  await expect(line.getByRole("textbox", { name: "What happens if the PCs ignore it?" })).toHaveValue("The guild paints over it and arrests a painter");
  await line.getByText("Give it a home…").click();
  const pick = line.getByRole("combobox", { name: "Give it a home" });
  await expect(line.getByRole("combobox", { name: "Session" })).toBeVisible();
  await pick.selectOption("arc");
  await expect(line.getByRole("combobox", { name: "PC" })).toBeVisible();
  await pick.selectOption("faction");
  await expect(line.getByRole("combobox", { name: "Faction" })).toBeVisible();
  await pick.selectOption("park");
  await expect(line.getByRole("button", { name: "Park it" })).toBeVisible();
});

test("entity page: timeline at the table and in the world (T-02.06.04)", async ({ page }) => {
  await page.goto("/dev/m1/entity");
  const timeline = page.getByRole("region", { name: "Timeline" });
  await expect(timeline).toContainText("Appeared in sessions 2, 4, 5");
  await expect(timeline).toContainText("first met in 4");
  const table = timeline.getByRole("tabpanel", { name: "At the table" });
  await expect(table.getByRole("listitem").first()).toContainText("Session 5: The ledger");
  await expect(table).toContainText("Hired the party to find the arsonist");

  await timeline.getByRole("tab", { name: /In the world/ }).click();
  const world = timeline.getByRole("tabpanel", { name: "In the world" });
  const order = await world.getByRole("link").allTextContents();
  expect(order.slice(0, 4)).toEqual(["Ysolde named harbormaster", "Session 2: Fog over Duskport", "The Saltmarsh Mill burns", "Session 4: Smoke over the mill"]);
  await expect(world).toContainText("No date yet: The Guild audit");
});

test("encounter builder: live difficulty, add from the library, save (F-04.05)", async ({ page }) => {
  await page.goto("/dev/m1/encounter");
  // Two level-3 PCs (Tamsin is absent): Low 300, Moderate 450, High 800. 4 goblins + a CR 1 wave = 400 XP.
  await expect(page.getByTestId("party")).toContainText("Party: 2 characters, level 3");
  await expect(page.getByTestId("party")).toContainText("Tamsin absent");
  await expect(page.getByTestId("difficulty")).toHaveText("Moderate");
  await expect(page.getByText("400 XP")).toBeVisible();
  await page.getByRole("button", { name: "One more Goblin Warrior" }).click();
  await page.getByRole("button", { name: "One more Goblin Warrior" }).click();
  await expect(page.getByText("500 XP")).toBeVisible();
  await expect(page.getByTestId("difficulty")).toHaveText("High");
  await expect(page.getByText("Unsaved changes")).toBeVisible();

  await page.getByLabel("Search monsters").fill("dragon");
  await page.getByRole("button", { name: "Add Adult Red Dragon" }).click();
  await expect(page.getByTestId("foe-group")).toHaveCount(3);
  await expect(page.getByTestId("difficulty")).toHaveText("Beyond High");

  await page.getByRole("button", { name: "What if…" }).click();
  await page.getByLabel("Party level").fill("20");
  await page.getByLabel("Party size").fill("6");
  await expect(page.getByTestId("difficulty")).toHaveText("Low");

  await page.getByRole("button", { name: "Save encounter" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
});

test("encounter list shows difficulty against the party", async ({ page }) => {
  await page.goto("/dev/m1/encounters");
  const mill = page.getByRole("link", { name: /Ambush at the mill/ });
  await expect(mill).toContainText("Moderate");
  await expect(mill).toContainText("waves on round 3");
  await expect(page.getByRole("link", { name: /Dock brawl/ })).toContainText("No monsters yet");
});

test("cockpit: add a prepared encounter and its wave to initiative", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  const tab = page.getByRole("button", { name: "Combat", exact: true });
  if (await tab.isVisible()) await tab.click();
  const pick = page.getByLabel("Encounter");
  await expect(pick).toHaveValue(/:1$/);
  await page.getByRole("button", { name: "Add encounter" }).click();
  // The sample fight already has Goblin Warriors 1–3, so the new four are 4–7.
  await expect(page.getByLabel("Damage or heal Goblin Warrior 7")).toBeVisible();
  await expect(pick).toHaveValue(/:3$/);
  await page.getByRole("button", { name: "Add encounter" }).click();
  await expect(page.getByLabel("Damage or heal Mill Wraith")).toBeVisible();
});

test("session zero: build the world together in six steps (Session −1/0)", async ({ page }) => {
  await page.goto("/dev/m1/zero");
  // Part 2 of the meeting (Stage 9): Build the world comes after the guide and safety tools.
  await page.getByRole("navigation", { name: "Session zero sections" }).getByRole("button", { name: /Build the world/ }).click();
  const steps = page.getByRole("navigation", { name: "Build steps" });
  await expect(steps.getByRole("button")).toHaveCount(6);
  await steps.getByRole("button", { name: /Genre statement/ }).click();
  const genre = page.getByRole("region", { name: "Step 2: Genre statement" });
  await expect(genre).toContainText("Each player brings: 2 favorite stories");
  await expect(genre.getByRole("textbox", { name: /^Genre statement/ })).toHaveValue(/every debt comes due/);
  await genre.getByRole("button", { name: "Next: Setting features →", exact: true }).click();
  await expect(page.getByRole("region", { name: "Step 3: Setting features" })).toContainText("Check each feature against your genre statement");
  await steps.getByRole("button", { name: /Factions, NPCs and places/ }).click();
  const cast = page.getByRole("region", { name: "Step 4: Factions, NPCs and places" });
  await expect(cast.getByRole("list", { name: "Made so far" })).toContainText("The Lamp Keepers");
  await expect(cast).toContainText("1 NPC has no faction yet.");
  await cast.getByRole("radio", { name: "NPC" }).click();
  await cast.getByLabel("Name").fill("Sister Brine");
  await cast.getByLabel("Belongs to").selectOption({ label: "The Lamp Keepers" });
  await cast.getByRole("button", { name: "Add npc" }).click();
  await expect(cast.getByRole("list", { name: "Made so far" })).toContainText("Sister Brine");
  await steps.getByRole("button", { name: /Pick where to start/ }).click();
  const pick = page.getByRole("region", { name: "Step 6: Pick where to start" });
  await expect(pick.getByRole("checkbox", { name: "Smugglers are bribing the lamp keeper" })).toBeChecked();
  await pick.getByRole("checkbox", { name: /The tide is rising/ }).check();
  await expect(pick).toContainText("2 picked");
  await pick.getByLabel("For session 1").selectOption("Smugglers are bribing the lamp keeper");
  await pick.getByRole("checkbox", { name: "Smugglers are bribing the lamp keeper" }).uncheck();
  await expect(pick.getByLabel("For session 1")).toHaveValue("");
  await expect(pick.getByRole("link", { name: "Open the Character Arcs sheet" })).toHaveAttribute("href", /\/c\/[^/]+\/story\/characters$/);
});

test("session zero: one entry box builds each list, and AI help fills genre, name, conflicts and the cast (notes #226, #239)", async ({ page }) => {
  await page.goto("/dev/m1/zero");
  // Part 2 of the meeting (Stage 9): Build the world comes after the guide and safety tools.
  await page.getByRole("navigation", { name: "Session zero sections" }).getByRole("button", { name: /Build the world/ }).click();
  const steps = page.getByRole("navigation", { name: "Build steps" });
  const givens = page.getByRole("region", { name: "Step 1: Givens" });
  const box = givens.getByRole("textbox", { name: "New givens" });
  await box.fill("The capital fell ten years ago");
  await box.press("Enter");
  await expect(givens.getByRole("list", { name: "Givens" })).toContainText("The capital fell ten years ago");
  await expect(box).toHaveValue("");
  await givens.getByRole("button", { name: "Remove The capital fell ten years ago" }).click();
  await expect(givens).toContainText("Nothing added yet.");
  await givens.getByRole("button", { name: "Next: Genre statement (top)" }).click();

  const genre = page.getByRole("region", { name: "Step 2: Genre statement" });
  const fav = genre.getByRole("form", { name: "Add a favorite" });
  await fav.getByLabel("Whose favorite").fill("Kim");
  await fav.getByLabel("What it is").fill("Over the Garden Wall");
  await fav.getByLabel("What they love about it").fill("Spooky and cozy at once");
  await fav.getByRole("button", { name: "Add favorite" }).click();
  await expect(genre.getByRole("list", { name: "Favorites" })).toContainText("Over the Garden Wall · Kim");

  await genre.getByRole("button", { name: "Suggest 3 genre statements" }).click();
  await genre.getByRole("button", { name: /Use this: Smugglers and saints/ }).click();
  await expect(genre.getByRole("textbox", { name: /^Genre statement/ })).toHaveValue(/Smugglers and saints/);
  await genre.getByRole("button", { name: "Suggest 3 working names" }).click();
  await genre.getByRole("button", { name: "Use this: Low Tide" }).click();
  await expect(genre.getByRole("textbox", { name: /^Working name/ })).toHaveValue("Low Tide");
  await genre.getByRole("button", { name: "Save and next: Setting features →", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");

  await steps.getByRole("button", { name: /Conflicts/ }).click();
  const conflicts = page.getByRole("region", { name: "Step 5: Conflicts" });
  await conflicts.getByRole("button", { name: "Suggest 3 conflicts" }).click();
  await conflicts.getByRole("button", { name: /Add to the list: The rising tide/ }).click();
  await expect(conflicts.getByRole("list", { name: "Conflicts" })).toContainText("The rising tide is drowning the poor quarter first");

  await steps.getByRole("button", { name: /Factions, NPCs and places/ }).click();
  const cast = page.getByRole("region", { name: "Step 4: Factions, NPCs and places" });
  await cast.getByRole("radio", { name: "Place" }).click();
  await cast.getByRole("button", { name: "Suggest 3 places" }).click();
  await cast.getByRole("button", { name: "Put in the form: Bellwater Chapel" }).click();
  await expect(cast.getByLabel("Name")).toHaveValue("Bellwater Chapel");
});

test("session zero: guide, world question, bonds and backstory (F-02.02)", async ({ page }) => {
  await page.goto("/dev/m1/zero");
  // One part at a time (layout pick, Dec 6 2026): the step list opens each part.
  const parts = page.getByRole("navigation", { name: "Session zero sections" });
  await expect(parts.getByRole("button")).toHaveCount(6);
  // Part 1 opens first (Stage 9): the guide, then safety; Part 2 builds the world.
  await expect(page.getByRole("button", { name: "Save guide" })).toBeVisible();
  await page.getByRole("button", { name: "Save guide" }).click();
  await expect(page.getByRole("status").first()).toHaveText("Saved and shared with your players.");

  // World question → lore credited to the player.
  await parts.getByRole("button", { name: "World questions" }).click();
  const mira = page.getByTestId("question-card").filter({ hasText: "Mira" });
  const asked = await mira.getByTestId("question").textContent();
  await mira.getByRole("button", { name: "Another question" }).click();
  await expect(mira.getByTestId("question")).not.toHaveText(asked ?? "");
  await mira.getByLabel("Mira's answer", { exact: true }).fill("The Drowned Choir. They sing under the bay.");
  await mira.getByRole("button", { name: "Save answer" }).click();
  await expect(page.getByRole("list", { name: "Answers" })).toContainText("The Drowned Choir");

  // Bonds: Tamsin isn't tied to anyone until one is added. Next moves one part on.
  await page.getByRole("button", { name: "Next part: Party bonds →" }).click();
  await expect(page.getByTestId("bond-check")).toHaveText("Not tied to anyone yet: Tamsin");
  const tamsin = page.getByRole("listitem", { name: "Tamsin bonds" });
  await tamsin.getByLabel("Who Tamsin knows").selectOption({ label: "Rook" });
  await tamsin.getByLabel("How Tamsin knows them").fill("Ran cons together in Duskport");
  await tamsin.getByRole("button", { name: "Add bond" }).click();
  await expect(page.getByTestId("bond-check")).toHaveText("Everyone knows someone in the party.");
  await expect(page.getByRole("listitem", { name: "Rook bonds" })).toContainText("Tamsin knows them: Ran cons together in Duskport");

  // Backstory intake counts what's filled.
  await parts.getByRole("button", { name: "Goals and backstories" }).click();
  await page.getByLabel("Mira: Short-term goal").fill("Find who sold her pact");
  await page.getByLabel("Mira: Long-term goal").fill("Break her pact before it comes due");
  await page.getByRole("button", { name: "Save Mira" }).click();
});

test("player campaign guide lists lines and veils without names", async ({ page }) => {
  await page.goto("/dev/m5/guide");
  await expect(page.getByRole("heading", { name: "Campaign guide" })).toBeVisible();
  const safety = page.getByRole("region", { name: "Keeping the table fun for everyone" });
  await expect(safety).toContainText("Spiders, described in detail");
  await expect(safety).toContainText("Romance beyond a kiss");
  await expect(page.getByText("Potions are a bonus action")).toBeVisible();
});

test("player guide shows what we built together and what to bring to session zero", async ({ page }) => {
  await page.goto("/dev/m5/guide");
  const built = page.getByRole("region", { name: /What we built together/ });
  await expect(built).toContainText("every debt comes due");
  await expect(built).toContainText("Conflicts we start with");
  const bring = page.getByRole("region", { name: "Bring to session zero" });
  await expect(bring).toContainText("1 faction, 2 NPCs and 2 places");
  await expect(bring.getByRole("link", { name: "Pitch an NPC" })).toHaveAttribute("href", /pitch\?type=npc/);
});

test("scenes: read-aloud, dialogue branches, outcomes, reorder and might-not-happen (F-04.04)", async ({ page }) => {
  await page.goto("/dev/m1/scenes");
  const bargain = page.getByRole("listitem", { name: "Scene: Bargain at the Drowned Eel" });
  await expect(bargain.getByLabel("Read aloud")).toContainText("Smoke from the hearth");
  const lines = bargain.getByRole("group", { name: "Dialogue" });
  await expect(lines.getByRole("link", { name: "Brann Kettle" })).toBeVisible();
  await expect(lines).toContainText("If they threaten: He calls for the watch");
  await expect(bargain.getByRole("group", { name: "Possible outcomes" }).getByRole("link", { name: "Ysolde's boots smell of lamp oil" })).toBeVisible();
  await expect(bargain.getByRole("link", { name: "The Drowned Eel" })).toBeVisible();

  const names = () => page.getByRole("listitem", { name: /^Scene:/ }).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  await page.getByRole("button", { name: "Move Ambush on the causeway earlier" }).click();
  expect(await names()).toEqual(["Scene: Bargain at the Drowned Eel", "Scene: Ambush on the causeway", "Scene: Ash on the water"]);

  const ash = page.getByRole("listitem", { name: "Scene: Ash on the water" });
  await expect(ash).toContainText("might not happen");
  await ash.getByRole("button", { name: "Will happen" }).click();
  await expect(ash).not.toContainText("might not happen");

  await bargain.getByRole("button", { name: "Played" }).click();
  expect((await names()).at(-1)).toBe("Scene: Bargain at the Drowned Eel");
});

test("cockpit scene pane shows the next scene open", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  await page.getByRole("navigation", { name: "Cockpit panes" }).getByRole("button", { name: "Scene" }).click();
  const scenes = page.getByRole("region", { name: "Scenes" });
  await expect(scenes.getByText("Smoke from the hearth")).toBeVisible();
  // Later scenes start collapsed.
  await expect(scenes.getByText("The mill's wheel creaks")).toBeHidden();
  // A collapsed scene still shows its move arrows, and moving it doesn't open it (#127).
  const items = scenes.getByRole("listitem", { name: /^Scene:/ });
  const last = items.last();
  const name = (await last.getAttribute("aria-label"))!.replace("Scene: ", "");
  const up = last.getByRole("button", { name: `Move ${name} earlier` });
  await expect(up).toBeVisible();
  await up.click();
  await expect(items.nth((await items.count()) - 2)).toHaveAttribute("aria-label", `Scene: ${name}`);
  await expect(scenes.getByText("The mill's wheel creaks")).toBeHidden();
});

test("campaign home: prep week shows one next step, then what prep needs", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-01T12:00:00"));
  await page.goto("/dev/m1/home");
  const next = page.getByRole("region", { name: "Next step" });
  await expect(next).toContainText("Prep week");
  await expect(next).toContainText("Session 6 · Into the marsh");
  await expect(next).toContainText("Saturday, Dec 5 (in 4 days)");
  await expect(next.getByRole("progressbar", { name: "Prep done" })).toBeVisible();
  await expect(next.getByRole("link", { name: /Continue prep: step 4/ })).toBeVisible();
  // Session 6 is planned, so Run session starts it (a form to the status action), not a bare link.
  await expect(next.getByRole("button", { name: "Run session" })).toBeVisible();
  await expect(next.locator('form input[name="status"]')).toHaveValue("live");
  await expect(page.getByRole("region", { name: "Last time" })).toContainText("Session 5 · Smoke over the mill");
  await expect(page.getByRole("region", { name: "Story arcs" })).toContainText("Who burned the mill?");
  await expect(page.getByRole("region", { name: "Character arcs" })).toContainText("Rook");
  await expect(page.getByRole("region", { name: "World turn" })).toBeVisible();
  await expect(page.getByRole("region", { name: "World" }).getByRole("link", { name: "Wiki", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Sessions" })).toContainText("Goblins in the mill ashes");
});

test("campaign home: game day starts the session, the day after asks for a debrief", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-05T12:00:00"));
  await page.goto("/dev/m1/home");
  const next = page.getByRole("region", { name: "Next step" });
  await expect(next).toContainText("Game day");
  await expect(next.getByRole("button", { name: "Start session 6 →" })).toBeVisible();
  await page.clock.setFixedTime(new Date("2026-11-29T12:00:00"));
  await page.reload();
  await expect(next).toContainText("Session 5 · Smoke over the mill was yesterday");
  await expect(next.getByRole("link", { name: "Debrief session 5 →" })).toHaveAttribute("href", /\/debrief$/);
});

test("entity page has an up link to its list", async ({ page }) => {
  await page.goto("/dev/m1/entity");
  await page.getByRole("link", { name: "Up to NPCs" }).click();
  await expect(page).toHaveURL(/\/dev\/m1\/lore$/);
});

test("pages below a tab show an up link in the shell", async ({ page }) => {
  await page.goto("/dev/m1/zero");
  await page.getByRole("navigation", { name: "Up a level" }).getByRole("link", { name: "Up to Prep" }).click();
  await expect(page).toHaveURL(/\/dev\/m1\/prep$/);
});

test("portal tabs reached through More link up to it on phones", async ({ page, isMobile }) => {
  await page.goto("/dev/m5/character");
  const back = page.getByRole("link", { name: "Up to More" });
  if (isMobile) await expect(back).toBeVisible();
  else await expect(back).toBeHidden();
  await page.goto("/dev/m5/more");
  await expect(page.getByRole("link", { name: "Up to More" })).toHaveCount(0);
});

test("printed prep: page edges repeat, Up link hidden, closed boxes print open (#135)", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  await page.evaluate(() => {
    const m = document.querySelector("main")!;
    m.insertAdjacentHTML("afterbegin", '<a data-up-link class="inline-flex print:hidden">↑ Campaign</a>');
    m.insertAdjacentHTML("beforeend", '<details id="closed-box"><summary>Box</summary><p>Inside</p></details>');
  });
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("[data-up-link]")).toBeHidden();
  await expect(page.locator("#closed-box p")).toBeVisible();
  const body = await page.evaluate(() => getComputedStyle(document.body).boxDecorationBreak || getComputedStyle(document.body).getPropertyValue("-webkit-box-decoration-break"));
  expect(body).toBe("clone");
});

test("prep pace: 7 minutes into Look back (4-minute budget) reads 3 min behind", async ({ page }) => {
  await page.clock.install();
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  await page.getByRole("group", { name: "Prep timer" }).getByRole("button", { name: "Start prep timer" }).click();
  await page.clock.runFor(7 * 60_000);
  await expect(page.getByRole("group", { name: "Prep timer" })).toContainText("7 min of 70");
  await expect(page.getByRole("status", { name: "Prep pace" })).toHaveText(/3 min behind/);
});

test("prep Suggest: three options for the open step, Add puts one in the checklist, a new batch by style", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  await page.getByRole("navigation", { name: "Prep steps" }).getByRole("button", { name: "Secrets and clues" }).click();
  const box = page.getByRole("region", { name: "Suggestions" });
  // One add box per step: the Look back box must not linger after switching steps.
  await expect(page.getByRole("textbox", { name: /^Add to / })).toHaveCount(1);
  await box.getByRole("button", { name: "Suggest 3" }).click();
  await expect(box.getByRole("button", { name: /^Add:/ })).toHaveCount(3);
  await box.getByRole("button", { name: /^Add: A secrets and clues idea: the harbor bell/ }).click();
  await expect(box.getByRole("button", { name: /^Added:/ })).toHaveCount(1);
  await expect(page.getByRole("checkbox", { name: /Ready: A secrets and clues idea: the harbor bell/ })).toBeVisible();
  await box.getByLabel("New batch:").selectOption("darker");
  await box.getByRole("button", { name: "Suggest again" }).click();
  await expect(box.getByText(/^Another secrets and clues idea/).first()).toBeVisible();
});

test("prep steps 2 and 3 show the Character Arcs sheet and Faction tracker", async ({ page }) => {
  await page.goto("/dev/m1/prep");
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  await steps.getByRole("button", { name: "The PCs: goals and spotlight" }).click();
  const arcs = page.getByRole("region", { name: "From your Character Arcs sheet" });
  await expect(arcs).toContainText("Mira: Connecting · vs Her patron, the thing beneath Duskport");
  await expect(arcs).toContainText("Rook: no arc yet · needs a spotlight moment");
  await steps.getByRole("button", { name: /^World turn/ }).click();
  const factions = page.getByRole("region", { name: "From your Faction tracker" });
  await expect(factions.getByRole("listitem").first()).toHaveText("The Tide Guild (antagonist): working on Buy out Harbormaster Quell");
  await expect(factions.getByRole("link", { name: "Open" })).toHaveAttribute("href", "/dev/m3/world#factions-h");
});

test("lore card picture grows into the page banner, and First seen always shows", async ({ page }) => {
  await page.goto("/dev/m1/lore");
  // Phones open Lore as a ledger with no pictures; the gallery has them.
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Gallery" }).click();
  await page.getByRole("list", { name: "Gallery" }).getByRole("link", { name: /Ysolde Varn/ }).click();
  await page.waitForURL(/lore%2F|\/lore\//);
  const saved = await page.evaluate(() => sessionStorage.getItem("dmtool:morph"));
  expect(saved).toContain('"w":');
  // The dev entity page is Ysolde's; arriving right after the click grows the banner out of the card.
  await page.goto("/dev/m1/entity");
  await expect(page.locator("[data-morphing]")).toHaveCount(1);
  await expect(page.locator("[data-morphing]")).toHaveCount(0);
  await expect(page.getByText("First seen")).toBeVisible();
});

test("cockpit: the TV button in the header jumps to the TV controls", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  await page.getByRole("button", { name: "TV", exact: true }).click();
  await expect(page.getByRole("button", { name: "Open TV window" })).toBeInViewport();
  await expect(page.getByRole("navigation", { name: "Cockpit panes" }).getByRole("button", { name: "Tools & TV" })).toHaveAttribute("aria-pressed", "true");
});

test("prep NPC card: suggested NPCs, about them, drafted lines, add to the checklist", async ({ page }) => {
  await page.goto("/dev/m1/prep");
  await page.getByRole("navigation", { name: "Prep steps" }).getByRole("button", { name: "NPC cards" }).click();
  const card = page.getByRole("region", { name: "Build an NPC card" });
  await card.getByRole("button", { name: /^NPC:/ }).click();
  const list = card.getByRole("listbox", { name: "NPC" });
  await expect(list).toContainText("Suggested for this session");
  await expect(list.getByRole("option").first()).toContainText("In last session (4)");
  await list.getByRole("option", { name: /Ysolde Varn/ }).click();
  await expect(card.getByRole("textbox", { name: "What they want", exact: true })).toHaveValue("The ledger back before the Guild sees it");
  await card.getByRole("button", { name: "Random: they say no if" }).click();
  await expect(card.getByRole("textbox", { name: "They say no if", exact: true })).not.toHaveValue("");
  await expect(card.getByRole("textbox", { name: "Replies (one per line)", exact: true })).toHaveValue(/^If .+: ".+"\n/);
  await expect(card.getByRole("textbox", { name: "The big moment", exact: true })).not.toHaveValue("");
  await card.getByRole("button", { name: "Fill with AI" }).click();
  await expect(card.getByRole("textbox", { name: "They say yes if", exact: true })).toHaveValue("you bring proof against the Guild");
  await card.getByRole("textbox", { name: "Opening line", exact: true }).fill('"Shut the door."');
  await card.getByRole("button", { name: "Add card to prep" }).click();
  await expect(card.getByRole("status")).toContainText("Added Ysolde Varn");
  await expect(page.getByRole("list", { name: "NPC cards checklist" })).toContainText('Opening line: "Shut the door."');
});
