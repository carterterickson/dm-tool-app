import { expect, test } from "@playwright/test";

// M3 screens on sample data (no database). World turn and rumor roll run in preview mode.

test("arcs: storyline lanes with the party marker", async ({ page }) => {
  await page.goto("/dev/m3/arcs");
  await expect(page.getByText("Party here", { exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Beats in The Tide Guild's grip" }).getByRole("listitem")).toHaveCount(5);
  await expect(page.getByText("↳ branches from Ysolde's offer")).toBeVisible();
});

test("characters: spotlight flags the quiet PC and shows hooks", async ({ page }) => {
  await page.goto("/dev/m3/characters");
  // C2 (card #568): one PC at a time, picked from the chips; Mira is the quiet one.
  const chips = page.getByRole("navigation", { name: "Player characters" });
  // Tamsin is the quiet one: her chip says so before she's opened.
  await expect(chips.getByRole("link", { name: /Tamsin.*needs a moment/ })).toBeVisible();
  await chips.getByRole("link", { name: /Mira/ }).click();
  await expect(page).toHaveURL(/\?pc=/);
  const mira = page.getByRole("article", { name: "Mira" });
  // Several arcs per PC: the arc on her sheet, then her extra pc_arc.
  const arcs = mira.getByRole("list", { name: /arcs$/ });
  await expect(arcs.locator(":scope > li")).toHaveCount(2);
  await expect(arcs).toContainText("Will Mira choose her sister over power?");
  await expect(arcs).toContainText("Will Mira break with her patron before the bill comes due?");
  await expect(page.getByLabel("Hook status: Her patron wants the Lantern")).toHaveValue("in play");
});

test("mysteries: three-clue warning and the hint ladder", async ({ page }) => {
  await page.goto("/dev/m3/mysteries");
  await expect(page.getByText("1 below three clues")).toBeVisible();
  await expect(page.getByText("Add 2 more clues")).toBeVisible();
  await expect(page.getByText("· stale")).toBeVisible();
  await page.getByRole("button", { name: /Reveal hint 1/ }).click();
  await expect(page.getByText("The door only changes words that aren't its own.")).toBeVisible();
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.getByText("Say “Echo”.")).toBeVisible();
});

test("world: roll a world turn, approve, and roll a rumor", async ({ page }) => {
  await page.goto("/dev/m3/world");
  await page.getByRole("button", { name: "Reroll" }).click();
  const events = page.getByRole("list", { name: "Proposed events" }).getByRole("listitem");
  await expect(events.first()).toBeVisible();
  await page.getByRole("button", { name: /Approve \d+ events/ }).click();
  await expect(page.getByText(/Preview: would save \d+ events/)).toBeVisible();
  await expect(page.getByRole("img", { name: "The King stirs: 6 of 6" })).toBeVisible();
  await page.getByRole("button", { name: /Roll a rumor \(7\)/ }).click();
  await expect(page.getByRole("button", { name: /Roll a rumor \(6\)/ })).toBeVisible();
});

test("mysteries: clue map and news sheet", async ({ page }) => {
  await page.goto("/dev/m3/mysteries");
  // Pick A (card #568): the clue map sits behind a button.
  await page.locator("summary", { hasText: "Clue map" }).click();
  await expect(page.getByRole("img", { name: /Clue map: 5 clues/ })).toBeVisible();
  await page.goto("/dev/m3/news");
  await expect(page.getByRole("heading", { name: "The Shattered Coast Crier" })).toBeVisible();
  await expect(page.getByText("Smugglers spotted near the mill")).toBeVisible();
  await expect(page.getByText("The guild bribed a councilor")).toHaveCount(0);
  await expect(page.getByText(/harbormaster drinks/)).toHaveCount(0);
});

test("arcs: beats are draggable", async ({ page }) => {
  await page.goto("/dev/m3/arcs");
  await expect(page.locator("li[draggable=true]")).toHaveCount(7);
});

test("cockpit: story tools in the agenda", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  const agenda = page.getByRole("button", { name: "Agenda", exact: true });
  if (await agenda.isVisible()) await agenda.click();
  const tools = page.getByRole("region", { name: "Story tools" });
  await expect(tools.getByRole("button", { name: "Tick Guild buys the berths", exact: true })).toBeVisible();
  await tools.getByText("Puzzles (1)").click();
  await tools.getByRole("button", { name: /Reveal hint 1/ }).click();
  await expect(tools.getByText("The door only changes words that aren't its own.")).toBeVisible();
  await tools.getByText("Rumors", { exact: true }).click();
  await tools.getByRole("button", { name: /Roll a rumor/ }).click();
  await expect(tools.getByRole("status")).toBeVisible();
});

test("debrief: move the party marker on an arc", async ({ page }) => {
  await page.goto("/dev/m2/debrief");
  const s = page.getByRole("region", { name: "Story arcs" });
  await expect(s.getByText("party is at “Ysolde's offer”")).toBeVisible();
  await expect(s.getByLabel("New beat for The Tide Guild's grip")).toHaveValue(/0{8}-0{4}-4000-8000-000000000112/);
});

test("world: NPC agendas list flagged NPCs and the preview world turn includes their move", async ({ page }) => {
  await page.goto("/dev/m3/world");
  const agendas = page.getByRole("list", { name: "NPC agendas" });
  await expect(agendas).toContainText("Harbormaster Quell");
  // Factions pick A (card #568): one row per NPC with what they want, their next move and where they are.
  const quell = agendas.getByRole("listitem").filter({ hasText: "Harbormaster Quell" });
  await expect(quell).toContainText("Now at Duskport");
  await expect(quell).toContainText("Next: Quietly raises the berth fees (+2 more)");
  await expect(page.getByRole("list", { name: "Proposed events" })).toContainText(/Harbormaster Quell/);
});

test("world: renown tracks, perks and suggestions from consequences", async ({ page }) => {
  await page.goto("/dev/m3/world");
  const board = page.getByRole("list", { name: "Renown" });
  const guild = board.getByRole("listitem").filter({ hasText: "The Tide Guild" }).first();
  await expect(guild.getByTestId("renown-tier")).toHaveText("Distrusted -3");
  await expect(guild).toContainText("Double berth fees");
  const ideas = page.getByRole("list", { name: "Suggested changes" });
  await expect(ideas.getByRole("listitem")).toHaveCount(2);
  await ideas.getByRole("listitem").filter({ hasText: "sank the guild" }).getByRole("button", { name: "Apply -1" }).click();
  await expect(guild.getByTestId("renown-tier")).toHaveText("Distrusted -4");
  await expect(ideas.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Raise renown with Duskport" }).click();
  await expect(board.getByRole("listitem").filter({ hasText: "Duskport" }).first().getByTestId("renown-tier")).toHaveText("Respected +5");
  await expect(board).toContainText("The harbor watch looks the other way");
  // Renown left the prep page (Carter, Dec 7); it lives here on the World page.
});

test("duplicates: pairs with reasons and a field-by-field merge", async ({ page }) => {
  await page.goto("/dev/m3/duplicates");
  const list = page.getByRole("list", { name: "Duplicate pairs" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list.getByText("Same name")).toBeVisible();
  await expect(list.getByText("One name contains the other")).toBeVisible();
  await page.getByLabel("Summary: keep Ysolde's").check();
  await page.getByLabel("Role: keep Ysolde's").check();
  await expect(page.getByLabel("Notes: keep both", { exact: true })).toBeChecked();
  await page.getByRole("button", { name: "Merge Ysolde into Ysolde Varn" }).click();
  await expect(page.getByRole("status")).toHaveText("Preview: would merge Ysolde into Ysolde Varn.");
});

for (const path of ["/dev/m1/story", "/dev/m1/prep"]) {
  test(`three-clue warning on ${path}`, async ({ page, isMobile }) => {
    await page.goto(path);
    if (path.endsWith("/prep")) {
      // On prep the warnings sit in the Develop blocks reference.
      await page.getByRole("navigation", { name: "Prep steps" }).getByRole("button", { name: /^Develop blocks/ }).click();
      if (isMobile) await page.getByRole("button", { name: "Reference", exact: true }).click();
    }
    const box = page.getByRole("region", { name: "Three-clue warnings" }).first();
    await expect(box.getByText("1 conclusion has fewer than three clues")).toBeVisible();
    await expect(box.getByText("Captain Marrow is alive")).toBeVisible();
    await expect(box.getByText("1 of 3 clues")).toBeVisible();
    await expect(box.getByText("Who set the mill fire?")).toHaveCount(0);
  });
}

test("cockpit: campaign date with season, holiday and advance time", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  const agenda = page.getByRole("button", { name: "Agenda", exact: true });
  if (await agenda.isVisible()) await agenda.click();
  const box = page.getByRole("region", { name: "Campaign date" });
  await expect(box.getByText("14 Highsun 1490")).toBeVisible();
  await expect(box.getByText(/Summer/)).toBeVisible();
  await box.getByRole("button", { name: "+1 day" }).click();
  await expect(box.getByRole("status")).toHaveText("Preview: would pass 1 day.");
});

test("monster workshop: quick monster, scale by CR, stats table", async ({ page }) => {
  await page.goto("/dev/m3/monsters?tab=quick");
  await page.getByLabel("Name").fill("Mire troll");
  await page.getByLabel("Challenge rating").selectOption("5");
  await page.getByLabel(/^Brute/).check();
  await expect(page.getByRole("heading", { name: "Mire troll" })).toBeVisible();
  await expect(page.getByText("Multiattack")).toBeVisible();
  await page.getByRole("button", { name: "Save to Homebrew" }).click();
  await expect(page.getByRole("status")).toHaveText("Preview: would save Mire troll to Homebrew.");

  await page.getByLabel("Other tools").selectOption({ label: "Scale a monster by CR" });
  const diff = page.getByRole("table", { name: "What changes" });
  await expect(diff.getByText("1/4 → 3")).toBeVisible();
  await page.getByLabel("Scale to").selectOption("8");
  await expect(diff.getByText("1/4 → 8")).toBeVisible();

  await page.getByLabel("Other tools").selectOption({ label: "Stats by CR table" });
  await expect(page.getByRole("table", { name: "Stats by CR" }).getByRole("row")).toHaveCount(35);
});

test("homebrew: build a monster with a live stat block, copy one from the Library (F-12.02)", async ({ page }) => {
  await page.goto("/dev/m3/monsters");
  await page.getByLabel("Name", { exact: true }).fill("Bog Wight");
  await page.getByLabel("Challenge rating").fill("3");
  await page.getByLabel("Armor Class").fill("14");
  // Each part of the form sits under its own numbered step.
  await expect(page.getByRole("heading", { name: "Step 4: Core numbers" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Step 3: Picture" })).toBeVisible();
  await page.getByLabel("Actions (on its turn)", { exact: true }).fill("Grave Grip. Melee Attack Roll: +5, reach 5 ft. Hit: 9 (2d6 + 2) Necrotic damage.");
  const block = page.getByRole("article", { name: "Bog Wight stat block" });
  await expect(block).toContainText("AC 14");
  await expect(block).toContainText("Grave Grip");
  await expect(block).toContainText("XP 700");

  // A missing name blocks the save and says why.
  await page.getByLabel("Name", { exact: true }).fill("");
  await expect(page.getByRole("list", { name: "Fix before saving" })).toContainText("Give it a name.");
  await expect(page.getByRole("button", { name: "Save to Homebrew" })).toBeDisabled();

  // Matches show as you type; there is no Find button.
  await page.getByLabel("Copy and modify a creature").fill("goblin");
  await expect(page.getByRole("button", { name: "Find" })).toHaveCount(0);
  await page.getByRole("list", { name: "Books and rules matches" }).getByRole("button", { name: /Goblin Warrior/ }).click();
  await expect(page.getByRole("status")).toHaveText("Copied Goblin Warrior. Make changes below, then save it.");
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Goblin Warrior");
  await page.getByLabel("Name", { exact: true }).fill("Goblin Mudrunner");
  await page.getByLabel("Speed").fill("30 ft., swim 30 ft.");
  await page.getByLabel("Hit Points").fill("14");
  // A picture shows on the stat block.
  await page.getByLabel("Picture file").setInputFiles({ name: "mud.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAALklEQVR4nO3NMQEAMAgAoLk0ZjKJ8a3g5wMFiOx6F/7JKhaLxWKxWCwWi8XilQGPOQE2r0th6AAAAABJRU5ErkJggg==", "base64") });
  await expect(page.getByRole("img", { name: "Picture of Goblin Mudrunner" }).first()).toBeVisible();
  const copy = page.getByRole("article", { name: "Goblin Mudrunner stat block" });
  await expect(copy).toContainText("Swim 30 ft.");
  await expect(copy).toContainText("Scimitar");
  await expect(copy).toContainText("HP 14");
  await expect(copy.getByRole("img", { name: "Picture of Goblin Mudrunner" })).toBeVisible();
  // Or pick a built-in icon: the picker already shows matches for the name, and a search finds the rest.
  const icons = page.getByRole("list", { name: "Pictures to pick from" });
  await expect(icons.getByRole("button", { name: "Use picture: Goblin", exact: true })).toBeVisible();
  const before = await copy.getByRole("img", { name: "Picture of Goblin Mudrunner" }).getAttribute("src");
  await page.getByLabel("Search pictures").fill("ogre");
  await expect(icons.getByRole("button").first()).toHaveAccessibleName("Use picture: Ogre");
  await icons.getByRole("button", { name: "Use picture: Ogre" }).click();
  await expect.poll(() => copy.getByRole("img", { name: "Picture of Goblin Mudrunner" }).getAttribute("src")).not.toBe(before);
  await expect(copy.getByRole("img", { name: "Picture of Goblin Mudrunner" })).toHaveAttribute("src", /^data:image\/(webp|jpeg);base64,/);
  // Step content sits centered on its card: the same gap on the left and the right.
  const picture = page.getByRole("region", { name: "Step 3: Picture" });
  const [card, body] = await Promise.all([picture.boundingBox(), page.getByLabel("Search pictures").boundingBox()]);
  expect(Math.abs(body!.x - card!.x - (card!.x + card!.width - body!.x - body!.width))).toBeLessThan(2);

  // Random and AI help with names and abilities.
  await page.getByRole("button", { name: "Random name" }).click();
  await expect(page.getByLabel("Name", { exact: true })).not.toHaveValue("Goblin Mudrunner");
  await page.getByRole("button", { name: "AI ideas for actions (on its turn)" }).click();
  const ideas = page.getByRole("list", { name: "Ideas for actions (on its turn)" });
  await ideas.getByRole("button", { name: /idea one$/ }).first().click();
  await expect(page.getByLabel("Actions (on its turn)", { exact: true })).toHaveValue(/Actions \(on its turn\) idea one$/);
  // Any AI idea can be edited before it's used (card #426).
  await page.getByRole("button", { name: "AI ideas for actions (on its turn)" }).click();
  await ideas.getByRole("button", { name: "Edit" }).nth(1).click();
  await ideas.getByLabel("Edit the suggestion").fill("Bite. Melee, one target, 1d6 + 2 piercing.");
  await ideas.getByRole("button", { name: "Use this" }).click();
  await expect(page.getByLabel("Actions (on its turn)", { exact: true })).toHaveValue(/Bite\. Melee, one target, 1d6 \+ 2 piercing\.$/);
  await page.getByLabel("Name", { exact: true }).fill("Goblin Mudrunner");
  await page.getByRole("button", { name: "Save to Homebrew" }).click();
  await expect(page.getByRole("status").last()).toHaveText("Saved Goblin Mudrunner to Homebrew.")
  // No book picker: homebrew never lands in an imported book.
  await expect(page.getByLabel("Save to")).toHaveCount(0);
});

test("homebrew: spell and magic item editors, JSON import (F-12.02)", async ({ page }) => {
  await page.goto("/dev/m3/monsters?tab=spell");
  await page.getByLabel("Copy and modify a spell").fill("ember");
  await page.getByRole("button", { name: /Ember Lance/ }).click();
  await expect(page.getByRole("status")).toContainText("Copied Ember Lance");
  await page.getByLabel("Name", { exact: true }).fill("Frost Lance");
  await page.getByLabel("Concentration").check();
  await page.getByLabel("Duration").fill("Up to 1 minute");
  const spell = page.getByRole("region", { name: "Spell: Frost Lance" });
  await expect(spell).toContainText("Level 2 Evocation");
  await expect(spell).toContainText("Concentration, up to 1 minute");
  await expect(spell).toContainText("V, S, M (a sliver of charcoal)");

  await page.getByRole("button", { name: /^Item or weapon/ }).click();
  await page.getByLabel("Item type").selectOption("Weapon");
  await page.getByLabel("Which weapon?", { exact: true }).selectOption("Longsword");
  await expect(page.getByRole("region", { name: "Magic item: Tidecaller's Shell" })).toContainText("Weapon (Longsword), Uncommon");
  // A weapon without rules yet: "New weapon type…" asks for its name.
  await page.getByLabel("Which weapon?", { exact: true }).selectOption({ label: "New weapon type…" });
  await page.getByLabel("Name the new weapon type").fill("Chain Sickle");
  await expect(page.getByRole("region", { name: "Magic item: Tidecaller's Shell" })).toContainText("Weapon (Chain Sickle), Uncommon");
  await page.getByLabel("Item type").selectOption("Wondrous Item");
  await page.getByLabel("Base item (optional)").fill("");
  await page.getByLabel("Requires attunement").check();
  await page.getByLabel("Rarity").selectOption("Very Rare");
  await expect(page.getByRole("region", { name: "Magic item: Tidecaller's Shell" })).toContainText("Wondrous Item, Very Rare (requires attunement)");

  await page.getByLabel("Other tools").selectOption({ label: "Import from JSON or pasted text" });
  await page.getByLabel("Paste JSON or a stat block").fill(
    JSON.stringify({ results: [{ name: "Bog Wight", challenge_rating: "3", armor_class: 14, hit_points: 45, speed: { walk: 30 } }, { name: "Mud Bolt", level: "1st-level", school: "evocation", desc: "Mud hits a target." }, { name: "Odd note" }] }),
  );
  await page.getByRole("button", { name: "Read it" }).click();
  await expect(page.getByRole("status")).toHaveText("Found 2 entries; skipped 1 that aren't monsters, spells or items.");
  const list = page.getByRole("list", { name: "Ready to import" });
  await expect(list).toContainText("Bog Wight");
  await expect(list).toContainText("Mud Bolt");
  await page.getByRole("button", { name: "Import 2 to Homebrew" }).click();
  await expect(page.getByRole("status")).toHaveText("Preview: would save 2 to Homebrew.");
});

test("cockpit: session timer counts down and nudges for a cliffhanger", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  // Laptops keep the timer in the sidebar's Time card; phones find it under Tools.
  if (!(await page.getByRole("complementary", { name: "Quick tools" }).isVisible()))
    await page.getByRole("navigation", { name: "Run screen panes" }).getByRole("button", { name: "Tools" }).click();
  const timer = page.getByLabel("Session timer");
  await expect(timer).toHaveText("Set end time");
  await timer.click();
  const soon = await page.evaluate(() => {
    const d = new Date(Date.now() + 20 * 60000);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  });
  await page.getByLabel("Planned end").fill(soon);
  await expect(timer).toContainText(`left · ends ${soon}`);
  const alert = page.getByRole("alert").filter({ hasText: "Steer toward a cliffhanger" });
  await expect(alert).toBeVisible();
  await alert.getByRole("button", { name: "Dismiss" }).click();
  await expect(alert).toHaveCount(0);
  // "We just took a break" confirms it (#110): the settings close and a line says when.
  await page.getByRole("button", { name: "We just took a break" }).click();
  await expect(page.getByRole("button", { name: "We just took a break" })).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Break logged at" })).toBeVisible();
  // Pause stops the played count; Resume starts it again (#140).
  const played = page.getByRole("group", { name: "Time played" });
  await played.getByRole("button", { name: "Pause" }).click();
  await expect(played.getByRole("button", { name: "Resume" })).toHaveAttribute("aria-pressed", "true");
  await expect(played.getByRole("status")).toContainText("Paused at");
  await played.getByRole("button", { name: "Resume" }).click();
  await expect(played.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(played.getByRole("status")).toHaveCount(0);
});

test("relationships: graph with filters and a focused entry's ties", async ({ page }) => {
  await page.goto("/dev/m3/graph");
  await expect(page.getByRole("img", { name: /Relationship graph: \d+ entries, 10 relationships/ })).toBeVisible();
  await page.getByLabel("Focus on").selectOption({ label: "Ysolde Varn" });
  const ties = page.getByRole("region", { name: "Ties of Ysolde Varn" });
  await expect(ties).toContainText("member (Paymaster): The Tide Guild");
  await expect(ties).toContainText("owes her 300 gp: Harbormaster Quell");
  await page.getByLabel("Focus on").selectOption({ label: "Harbormaster Quell" });
  await expect(page.getByRole("region", { name: "Ties of Harbormaster Quell" })).toContainText("is owed by: Ysolde Varn");
  await page.getByRole("button", { name: "Family", exact: true }).click();
  await expect(page.getByRole("img", { name: /5 entries, 4 relationships/ })).toBeVisible();
});

test("world: faction attitude shifts when renown crosses a band", async ({ page }) => {
  await page.goto("/dev/m3/world");
  const guild = page.getByRole("list", { name: "Renown" }).getByRole("listitem").filter({ hasText: "The Tide Guild" }).first();
  await expect(guild.getByTestId("renown-attitude")).toHaveText("Attitude: wary");
  const lower = page.getByRole("button", { name: "Lower renown with The Tide Guild" });
  await lower.click();
  await lower.click();
  await expect(guild.getByTestId("renown-tier")).toHaveText("Distrusted -5");
  await expect(guild.getByTestId("renown-attitude")).toHaveText("Attitude: wary");
  await lower.click();
  await expect(guild.getByTestId("renown-tier")).toHaveText("Enemies -6");
  await expect(guild.getByTestId("renown-attitude")).toHaveText("Attitude: hostile");
  await expect(page.getByRole("status").filter({ hasText: "now hostile" })).toHaveText("The Tide Guild is now hostile toward the party.");
});

test("relationships: family tree by generation", async ({ page }) => {
  await page.goto("/dev/m3/graph");
  await page.getByRole("button", { name: "Family tree" }).click();
  await page.getByLabel("Family of", { exact: true }).selectOption({ label: "Mira" });
  const tree = page.getByRole("list", { name: "Family of Mira" });
  await expect(tree.getByRole("heading")).toHaveText(["Parents' generation", "Same generation", "Children's generation"]);
  await expect(tree.getByTestId("family-person").filter({ hasText: "Pell" })).toContainText("child of Ilse (adopted)");
  await expect(tree.getByTestId("family-person").filter({ hasText: "Mira" })).toContainText("child of Old Veska");
});

test("relationships: add a typed relationship with attitude", async ({ page }) => {
  await page.goto("/dev/m3/graph");
  await page.getByText("Add a relationship").click();
  const form = page.locator("form").filter({ hasText: "Add relationship" });
  await form.getByLabel("From", { exact: true }).selectOption({ label: "Pell" });
  await form.getByLabel("To", { exact: true }).selectOption({ label: "Tamsin" });
  await form.getByLabel("Kind").selectOption({ label: "Debt" });
  await form.getByLabel("Attitude").selectOption({ label: "-2 hostile" });
  await form.getByLabel("From’s side reads").fill("owes 40 gp");
  await form.getByLabel("Since").fill("3 Thaw 1490");
  await form.getByRole("button", { name: "Add relationship" }).click();
  const ties = page.getByRole("region", { name: "Ties of Pell" });
  await expect(ties).toContainText("owes 40 gp: Tamsin · -2 hostile · since 3 Thaw 1490");
  await ties.getByRole("button", { name: "Remove tie with Tamsin" }).click();
  await expect(ties).not.toContainText("owes 40 gp");
});

test("duplicates: Not duplicates and Related take a pair off the list", async ({ page }) => {
  await page.goto("/dev/m3/duplicates");
  const list = page.getByRole("list", { name: "Duplicate pairs" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await list.getByRole("listitem").first().getByRole("button", { name: "Not duplicates" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("status")).toContainText("marked as different");
  const last = list.getByRole("listitem").first();
  await last.getByRole("button", { name: "Related…" }).click();
  await last.getByRole("combobox").selectOption("sits beneath");
  await last.getByRole("button", { name: "Save as related" }).click();
  await expect(page.getByText("No likely duplicates. Nice and tidy.")).toBeVisible();
  await expect(page.getByRole("status")).toContainText("sits beneath");
});

test("duplicates: How they connect is a fixed list, and a new one joins it for the next pair", async ({ page }) => {
  await page.goto("/dev/m3/duplicates");
  const list = page.getByRole("list", { name: "Duplicate pairs" });
  const first = list.getByRole("listitem").first();
  await first.getByRole("button", { name: "Related…" }).click();
  const pick = first.getByRole("combobox");
  await expect(pick.locator("optgroup[label=Standard] option")).toHaveCount(15);
  await expect(pick.locator("option", { hasText: "owes a debt to" })).toHaveCount(1);
  await expect(first.getByRole("textbox")).toHaveCount(0);
  await first.getByRole("button", { name: "Save as related" }).click();
  await expect(first.getByRole("alert")).toHaveText("Pick how they connect.");
  await pick.selectOption({ label: "+ Add a new one…" });
  await first.getByRole("textbox", { name: /New connection/ }).fill("hides in");
  await first.getByRole("button", { name: "Save as related" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(1);
  const next = list.getByRole("listitem").first();
  await next.getByRole("button", { name: "Related…" }).click();
  await expect(next.getByRole("combobox").locator("optgroup[label='Added in this world'] option")).toHaveText(["owes a debt to", "hides in"]);
});

test("the Wiki lists its pages as tabs at the top, and only Wiki is lit in the rail (card #569)", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones get the pages as a dropdown");
  await page.goto("/dev/m3/duplicates");
  const tabs = page.getByRole("navigation", { name: "Wiki pages" });
  await expect(tabs.getByRole("link")).toHaveText(["Entries", "Books and rules", "Relationships", "Possible duplicates"]);
  await expect(tabs.getByRole("link", { name: "Possible duplicates" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("list", { name: "Wiki pages" })).toHaveCount(0);
});

test("merge rows show a linked place's name, not its id", async ({ page }) => {
  await page.goto("/dev/m3/duplicates");
  const home = page.getByRole("group", { name: "Home" });
  await expect(home).toContainText("Duskport");
  await expect(home).not.toContainText("00000000-0000");
});

test("characters: Character arcs sheet pairs obstacles with struggles and rolls a leading question", async ({ page }) => {
  await page.goto("/dev/m3/characters");
  const sheet = page.getByRole("table", { name: "Character arcs sheet" });
  const mira = sheet.getByRole("row", { name: "Mira" });
  await expect(page.getByLabel("Arc type for Mira")).toHaveValue("connecting");
  await expect(page.getByLabel("Arc stage for Mira")).toHaveValue("rising action");
  await expect(mira).toContainText("Her patron, the thing beneath Duskport");
  await expect(mira).toContainText("A broken bond with Ilse");
  // Tamsin is seeking with an obstacle but no struggle: suggestions and a question for the missing half.
  const tamsin = sheet.getByRole("row", { name: "Tamsin" });
  await expect(tamsin).toContainText("Talk with the player about a struggle");
  await tamsin.getByText("Not set · struggles that fit").click();
  await expect(tamsin).toContainText("Grief for something lost that might still be found");
  // No dice shown (review #500): a question for the player.
  await tamsin.getByRole("button", { name: "Get a question" }).click();
  await expect(page.getByRole("status", { name: "Leading question for Tamsin" })).toContainText(/^Ask .+: \S/);
  await expect(tamsin.getByRole("link", { name: "Edit Tamsin's arc" })).toBeVisible();
  await page.getByText("What the words mean").click();
  await expect(page.getByText("An outside source of conflict")).toBeVisible();
});

test("world: Faction tracker shows the goal ladder, archetype and role", async ({ page }) => {
  await page.goto("/dev/m3/world");
  const guild = page.getByRole("article", { name: "The Tide Guild" });
  await expect(guild.getByRole("list", { name: "The Tide Guild goals" }).getByRole("listitem")).toHaveText([
    "LongOwn every berth in Duskport",
    "MidWin the harbor vote at Midsummer",
    "ShortBuy out Harbormaster Quell",
    "ShortScare the fishers into selling",
  ]);
  await expect(guild).toContainText("labor");
  await expect(guild).toContainText("antagonist");
  await expect(guild).toContainText("in The Duskport docks, expanding into Saltmarsh Mill");
  await expect(page.getByRole("article", { name: "Marsh Smugglers" }).getByRole("list", { name: "Marsh Smugglers goals" })).toContainText("MidNot set");
});

test("world: each faction card has an Edit link and a goal clock picker (reviews #200)", async ({ page }) => {
  await page.goto("/dev/m3/world");
  const smugglers = page.getByRole("article", { name: "Marsh Smugglers" });
  await expect(smugglers.getByRole("link", { name: "Edit faction Marsh Smugglers" })).toHaveAttribute("href", /\/lore\/[^/]+\/edit$/);
  await smugglers.getByRole("button", { name: /goal clock for Marsh Smugglers/ }).click();
  const form = smugglers.getByRole("form", { name: "Goal clock for Marsh Smugglers" });
  await form.getByRole("combobox", { name: "Goal clock" }).selectOption("new");
  await expect(form.getByRole("textbox", { name: "New clock name" })).toBeVisible();
  await expect(form.getByRole("combobox", { name: "Segments" })).toHaveValue("6");
  await form.getByRole("button", { name: "Cancel" }).click();
  await expect(form).toHaveCount(0);
});

test("story pages: laptops use the sidebar, phones get all six as tabs (reviews #199, #294)", async ({ page }) => {
  await page.goto("/dev/m3/characters");
  await expect(page.getByRole("heading", { level: 1, name: "Character arcs" })).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Story sections" });
  if ((page.viewportSize()?.width ?? 1280) < 640) {
    await expect(tabs.getByRole("link")).toHaveText(["Threads and secrets", "Character arcs", "Story arcs", "Mysteries", "World turn", "Factions and clocks"]);
    await expect(tabs.getByRole("link", { name: "Character arcs" })).toHaveAttribute("aria-current", "page");
  } else {
    await expect(tabs).toBeHidden();
    await expect(page.getByRole("list", { name: "Story pages" }).getByRole("link")).toHaveText(["Threads and secrets", "Character arcs", "Story arcs", "Mysteries", "World turn", "Factions and clocks"]);
  }
});

test("the sidebar stays put while the page scrolls, and scrolls itself to reach every item (note #306)", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1280) < 640, "laptop rail only");
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto("/dev/m3/characters");
  // The page body streams in (it reads ?pc=), so wait for it before scrolling.
  await expect(page.getByRole("navigation", { name: "Player characters" })).toBeVisible();
  const rail = page.locator("nav.rail");
  const before = await rail.boundingBox();
  await page.mouse.wheel(0, 1500);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  expect((await rail.boundingBox())!.y).toBeCloseTo(before!.y, 0);
  // Taller than the window: the rail scrolls on its own and the last item comes into view.
  const settings = rail.getByRole("link", { name: "Settings", exact: true });
  await settings.scrollIntoViewIfNeeded();
  await expect(settings).toBeInViewport();
});

test("homebrew: balance step shows Weak / Fair / Strong, a tip and the 3 closest official monsters (Stage 7)", async ({ page }) => {
  await page.goto("/dev/m3/monsters");
  const step = page.getByRole("region", { name: "Step 8: Balance" });
  await expect(step).toContainText("Fill in Hit Points and at least one attack");
  await page.getByLabel("Name", { exact: true }).fill("Bog Ogre");
  await page.getByLabel("Type").fill("giant");
  await page.getByLabel("Armor Class").fill("11");
  await page.getByLabel("Hit Points").first().fill("68");
  await page.getByLabel("Challenge rating").fill("2");
  await page.getByLabel("Actions (on its turn)", { exact: true }).fill("Greatclub. Melee Attack Roll: +6, reach 5 ft. Hit: 13 (2d8 + 4) Bludgeoning damage.");
  await expect(step.getByText("Fair for CR 2")).toBeVisible();
  const table = step.getByRole("table");
  await expect(table.getByRole("columnheader", { name: "Ogre", exact: true })).toBeVisible();
  await expect(table.getByRole("columnheader")).toHaveCount(5);
  await expect(page.getByRole("heading", { name: "Step 9: Save" })).toBeVisible();
  await step.screenshot({ path: `test-results/balance-fair-${test.info().project.name}.png` });

  await page.getByLabel("Hit Points").first().fill("250");
  await expect(step.getByText("Strong for CR 2")).toBeVisible();
  await expect(step).toContainText("Cut its HP to about");
});

test("characters: arc AI options open side by side in a tray under the PC's row (notes on #344, #482)", async ({ page }) => {
  await page.goto("/dev/m3/characters");
  const tamsin = page.getByRole("table", { name: "Character arcs sheet" }).getByRole("row", { name: "Tamsin" });
  const cell = tamsin.getByRole("cell").filter({ hasText: "Internal struggle" });
  await cell.getByRole("button", { name: "Suggest a struggle for Tamsin with AI" }).click();
  const tray = tamsin.getByRole("group", { name: "AI suggestions: struggles for Tamsin" });
  const guilt = tray.getByRole("button", { name: /^Guilt over the crew she left on the reef\.$/ });
  await expect(guilt).toBeVisible();
  await expect(tray).not.toContainText("She tells herself");
  // One "Three more", in the tray; the cell's button says where the options are.
  await expect(tamsin.getByRole("button", { name: "Three more" })).toHaveCount(1);
  await expect(cell.getByRole("button", { name: "Hide options" })).toBeVisible();
  // Laptop: the three options share one line, and Read all sits on the sentence's own line.
  const picks = tray.getByRole("button").filter({ hasNotText: /Read all|Three more|Close|Edit/ });
  await expect(picks).toHaveCount(3);
  if ((page.viewportSize()?.width ?? 0) >= 768) {
    const tops = await Promise.all([0, 1, 2].map(async (i) => (await picks.nth(i).boundingBox())!.y));
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(2);
    const readAll = tray.getByRole("button", { name: "Read all" }).first();
    const text = tray.getByText("Guilt over the crew she left on the reef.", { exact: true });
    expect(Math.abs((await readAll.boundingBox())!.y - (await text.boundingBox())!.y)).toBeLessThan(24);
  }
  await tray.getByRole("button", { name: "Read all" }).first().click();
  await expect(tray).toContainText("She tells herself she had no choice.");
  await tray.getByRole("button", { name: "Close" }).click();
  await expect(tray).toBeHidden();

  // A long saved obstacle reads as one line; More opens the whole text.
  const mira = page.getByRole("table", { name: "Character arcs sheet" }).getByRole("row", { name: "Mira" });
  await expect(mira.getByText("Her patron, the thing beneath Duskport, wants the Lantern lit.", { exact: true })).toBeVisible();
  await expect(mira.getByText(/Midsummer vote/)).toBeHidden();
  await mira.getByText("More", { exact: true }).click();
  await expect(mira.getByText(/Midsummer vote/)).toBeVisible();
});
