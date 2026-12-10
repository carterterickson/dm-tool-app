import { expect, test } from "@playwright/test";

// M5 player portal on sample data (no database): the real components with no-op actions.
// The security rules themselves are proven in supabase/tests/m5_players.sql.

test("player home: private nudge, recently learned, quest log", async ({ page }) => {
  await page.goto("/dev/m5/home");
  await expect(page.getByRole("region", { name: "From your DM" })).toContainText("recognizes the symbol");
  const learned = page.getByRole("region", { name: "Recently learned" });
  await expect(learned).toContainText("Learned since session 5");
  await expect(learned.getByRole("link", { name: /Lantern of Low Tide/ })).toContainText("New");
  const quests = page.getByRole("region", { name: "Quest log" });
  await expect(quests.getByRole("listitem").first()).toContainText("Who burned the mill?");
});

test("wiki: search, name-only tier, hidden links are plain text", async ({ page }) => {
  await page.goto("/dev/m5/wiki");
  await page.getByLabel("Search the wiki").fill("grey lady");
  await expect(page.getByRole("list", { name: "Search results" })).toContainText("Ysolde Varn");
  // Same Cards / Gallery / Table views as the DM's wiki (Carter, Dec 7); a name-only entry says so.
  await expect(page.getByRole("group", { name: "View" })).toBeVisible();
  await expect(page.locator("tr, li").filter({ hasText: "The hooded stranger" }).first()).toContainText("You only know the name.");

  await page.goto("/dev/m5/entity");
  await expect(page.getByRole("heading", { name: "Ysolde Varn" })).toBeVisible();
  // The Drowned Eel is revealed (a link); Captain Marrow is not (plain text, no link, no hint).
  await expect(page.getByRole("link", { name: "The Drowned Eel", exact: true })).toBeVisible();
  await expect(page.getByText("Captain Marrow")).toBeVisible();
  await expect(page.getByRole("link", { name: "Captain Marrow" })).toHaveCount(0);
});

test("my turn card (card #496): rule box, +/−, movement, spells, HP, rests and uses", async ({ page }) => {
  await page.goto("/dev/m5/aids");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const action = page.getByRole("region", { name: "Action", exact: true });
  const reaction = page.getByRole("region", { name: "Reaction", exact: true });
  const turn = page.getByRole("region", { name: "This turn" });
  await expect(action).toContainText("Dodge");
  // Follows the character: a warlock's reaction spell sits on the Reaction card.
  await expect(reaction).toContainText("Hellish Rebuke");
  await expect(page.getByRole("region", { name: "Bonus action" })).toContainText("Misty Step");
  const rp = page.getByRole("region", { name: "Roleplay card" });
  await expect(rp.getByRole("listitem")).toHaveCount(3);
  await expect(rp).toContainText("deep water");

  // Tap an option: the rule box opens under the cards; Perform this action counts it.
  await action.getByRole("button", { name: "Dodge", exact: true }).click();
  const box = page.getByRole("region", { name: "Dodge rule" });
  await expect(box).toContainText("disadvantage");
  await box.getByRole("button", { name: "Perform this action" }).click();
  await expect(action.getByLabel("0 of 1 left")).toBeVisible();
  await expect(turn.getByRole("list", { name: "Used this turn" })).toContainText("Dodge");
  // A second action is refused until + adds one; − spends one on something else.
  await action.getByRole("button", { name: "Attack", exact: true }).click();
  await expect(page.getByRole("region", { name: "Attack rule" }).getByRole("list", { name: "What to roll" })).toContainText("Dagger: +4 to hit");
  await expect(page.getByRole("button", { name: "No action left" })).toBeDisabled();
  await page.getByRole("region", { name: "Attack rule" }).getByRole("button", { name: "Close" }).click();
  await action.getByRole("button", { name: /Add one action/ }).click();
  await expect(action.getByLabel("1 of 2 left")).toBeVisible();
  await action.getByRole("button", { name: /Use one action on something else/ }).click();
  await expect(action.getByLabel("0 of 2 left")).toBeVisible();

  // Movement: feet moved and left; Dash adds the speed again.
  const move = turn.getByRole("group", { name: "Movement" });
  await move.getByRole("button", { name: "Moved 10 feet" }).click();
  await expect(move).toContainText("Moved 10 ft · 20 ft left of 30");

  // Kept on reload, cleared by a new turn.
  await page.reload();
  await expect(turn.getByRole("list", { name: "Used this turn" })).toContainText("Dodge");
  await turn.getByRole("button", { name: "Start a new turn" }).click();
  await expect(action.getByLabel("1 of 1 left")).toBeVisible();

  // A spell: range, shape, what to roll, and the slot it spends.
  const spells = page.getByRole("region", { name: "Spells" });
  await expect(spells).toContainText("Save DC 13");
  await spells.getByRole("button", { name: /Eldritch Blast/ }).click();
  const eb = page.getByRole("region", { name: "Eldritch Blast spell" });
  await expect(eb).toContainText("+5 to hit");
  await expect(eb).toContainText("120 feet");
  await eb.getByRole("button", { name: "Perform this action" }).click();
  await expect(action.getByLabel("0 of 1 left")).toBeVisible();
  await reaction.getByRole("button", { name: /Reaction spell/ }).click();
  await page.getByRole("region", { name: "Reaction spell rule" }).getByRole("button", { name: /Hellish Rebuke/ }).click();
  const rebuke = page.getByRole("region", { name: "Hellish Rebuke spell" });
  await expect(rebuke).toContainText("DC 13 Dexterity save");
  await rebuke.getByLabel("Slot to spend").selectOption("2");
  await rebuke.getByRole("button", { name: "Perform this action" }).click();
  await expect(reaction.getByLabel("0 of 1 left")).toBeVisible();
  await expect(spells.getByText("0 of 2 left")).toBeVisible();

  // HP: damage takes temp first; a short rest spends hit dice and brings back pact slots.
  const hp = page.getByRole("region", { name: "Hit points" });
  await expect(hp.getByLabel("19 of 24 hit points")).toBeVisible();
  await hp.getByLabel("Amount").fill("5");
  await hp.getByRole("button", { name: "Damage" }).click();
  await expect(hp.getByLabel("14 of 24 hit points")).toBeVisible();
  await hp.getByRole("button", { name: "Short rest", exact: true }).click();
  const rest = hp.getByRole("group", { name: "Short rest" });
  await expect(rest).toContainText("Pact slots");
  await rest.getByRole("button", { name: "One more hit die" }).click();
  await rest.getByLabel("HP healed").fill("6");
  await rest.getByRole("button", { name: "Finish short rest" }).click();
  await expect(hp.getByLabel("20 of 24 hit points")).toBeVisible();
  await expect(spells.getByText("2 of 2 left")).toBeVisible();
  await expect(hp).toContainText("Preview: not saved");

  // Key features: limited ones get checkboxes.
  const feats = page.getByRole("region", { name: "Key features" });
  await feats.getByLabel("Magical Cunning use 1 spent").check();
  await page.getByRole("button", { name: "Long rest", exact: true }).click();
  await hp.getByRole("button", { name: "Finish long rest" }).click();
  await expect(hp.getByLabel("24 of 24 hit points")).toBeVisible();
  await expect(feats.getByLabel("Magical Cunning use 1 spent")).not.toBeChecked();

  // Rules words: one at a time from a dropdown.
  await page.getByLabel("Pick a rules word").selectOption("Advantage");
  await expect(page.getByRole("region", { name: "Rules words" })).toContainText("keep the higher one");
});

test("DM players page: invite link, who plays whom, reveal tiers", async ({ page }) => {
  await page.goto("/dev/m5/players");
  await expect(page.getByRole("textbox", { name: "Invite link" })).toHaveValue(/\/join\/3f9c2a7e/);
  await expect(page.getByText("Old link (expired)")).toBeVisible();
  await expect(page.getByLabel("Player for Mira")).toHaveValue("00000000-0000-4000-8000-00000000a001");
  await expect(page.getByLabel("What players see of The hooded stranger")).toHaveValue("name");
});

test("phone: tabs sit at the bottom within thumb reach", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone only");
  await page.goto("/dev/m5/home");
  const nav = page.getByRole("navigation", { name: "Player sections" }).last();
  const box = await nav.boundingBox();
  const vh = page.viewportSize()!.height;
  expect(box!.y + box!.height).toBeGreaterThan(vh - 4);
  for (const b of await nav.getByRole("link").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test("live phone: fogged map, tokens, turn order and a private nudge", async ({ page }) => {
  await page.goto("/dev/m5/live");
  await expect(page.getByRole("status")).toContainText("Live");
  await expect(page.getByRole("alert").filter({ hasText: "Just for you" })).toContainText("patron's name");
  const map = page.getByRole("img", { name: "Battle map" }).or(page.getByLabel("Battle map"));
  await expect(map.locator("g[aria-label='Ogre']")).toHaveCount(1);
  // Phones switch tabs; laptops show the map and turn order side by side.
  const orderTab = page.getByRole("button", { name: "Turn order" });
  if (await orderTab.isVisible()) await orderTab.click();
  else await expect(map).toBeVisible();
  const order = page.getByRole("region", { name: "Turn order" });
  await expect(order).toContainText("Round 2");
  await expect(order.locator("[aria-current='step']")).toContainText("Mira");
});

test("handouts, recaps and the More menu", async ({ page }) => {
  await page.goto("/dev/m5/handouts");
  await expect(page.getByRole("listitem").filter({ hasText: "Sealed letter" })).toContainText("Just for you");
  await page.goto("/dev/m5/recaps");
  await expect(page.getByRole("heading", { name: "Session 5: Smoke over the mill" })).toBeVisible();
  // Unrevealed people stay plain text; unfilled prompts are dropped.
  await expect(page.getByRole("link", { name: "Captain Marrow" })).toHaveCount(0);
  await expect(page.getByText("Add one more thing")).toHaveCount(0);
  await page.goto("/dev/m5/home");
  await expect(page.getByRole("region", { name: "Previously on" })).toContainText("scorched ledger page");
  await page.goto("/dev/m5/more");
  await expect(page.getByRole("main").getByRole("link", { name: /Handouts/ })).toBeVisible();
});

test("DM players page: hand out a file and share to phones", async ({ page }) => {
  await page.goto("/dev/m5/players");
  await expect(page.getByRole("link", { name: "Share to phones" })).toBeVisible();
  const handouts = page.getByRole("region", { name: "Share handouts with players" });
  await expect(handouts.getByLabel("Give to")).toContainText("Jo only");
  await expect(handouts.getByRole("listitem").filter({ hasText: "Sealed letter" })).toContainText("Jo");
});

test("pitch lore: a player sends a pitch and sees the DM's ask", async ({ page }) => {
  await page.goto("/dev/m5/pitch");
  const mine = page.getByRole("region", { name: "Your pitches" });
  await expect(mine.getByRole("listitem").filter({ hasText: "Old Netta" })).toContainText("Can she be a little scary too?");
  await page.getByLabel("Name").fill("The Salt Choir");
  await page.getByLabel("Your idea").fill("Drowned sailors sing on foggy nights.");
  await page.getByRole("button", { name: "Send to DM" }).click();
  await expect(page.getByRole("status")).toContainText("Sent to your DM");
  await expect(mine.getByRole("listitem").first()).toContainText("The Salt Choir");
  await expect(mine.getByTestId("pitch-status").first()).toHaveText("Waiting");

  await page.getByRole("radio", { name: "Add to a page" }).click();
  await expect(page.getByRole("combobox", { name: "Page" })).toBeVisible();
});

test("wiki entry links to pitching an addition", async ({ page }) => {
  await page.goto("/dev/m5/entity");
  await expect(page.getByRole("link", { name: /Pitch an addition/ })).toHaveAttribute("href", /\/pitch\?to=/);
});

test("approval inbox: filter by source, approve, approve as rumor, bulk approve", async ({ page }) => {
  await page.goto("/dev/m5/approvals");
  const waiting = page.getByRole("list", { name: "Waiting" });
  await expect(waiting.getByRole("listitem").filter({ has: page.getByRole("heading") })).toHaveCount(4);
  await expect(waiting).toContainText("“…three hundred gold");

  await page.getByRole("button", { name: /^Transcript/ }).click();
  await expect(waiting.getByRole("heading")).toHaveCount(1);
  await page.getByRole("button", { name: /^All/ }).click();

  const bell = waiting.getByRole("listitem", { name: /The Drowned Bell/ });
  await bell.getByRole("button", { name: "Edit first" }).click();
  await bell.getByLabel("Name").fill("Bell of Duskport");
  await bell.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(waiting.getByRole("heading")).toHaveCount(3);

  await waiting.getByRole("listitem", { name: /Tide Guild/ }).getByRole("button", { name: "As rumor" }).click();
  await expect(waiting.getByRole("heading")).toHaveCount(2);

  for (const box of await waiting.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "Approve 2 selected" }).click();
  await expect(page.getByText("Nothing waiting", { exact: true })).toBeVisible();
  await page.getByText(/^Decided/).click();
  await expect(page.getByText("Bell of Duskport")).toBeVisible();
  await expect(page.getByText("Approved as rumor · Alex")).toBeVisible();
});

test("guest join: name only, clear message when guests are off", async ({ page }) => {
  // Never create real users from a preview test: answer the anonymous sign-in with "disabled".
  await page.route("**/auth/v1/signup**", (route) =>
    route.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ code: 422, error_code: "anonymous_provider_disabled", msg: "Anonymous sign-ins are disabled" }) }),
  );
  await page.goto("/dev/m5/join-guest");
  const go = page.getByRole("button", { name: "Join without an account" });
  await expect(go).toBeDisabled();
  await page.getByLabel("Join with just your name").fill("Living room TV");
  await go.click();
  await expect(page.getByRole("alert").filter({ hasText: "Sign in instead" })).toBeVisible({ timeout: 15000 });
});

test("player world map: party pins, tap for name and wiki link, DM sharing list", async ({ page }) => {
  await page.goto("/dev/m5/maps");
  const map = page.getByRole("img", { name: "Map of The Shattered Coast" });
  await expect(map).toBeVisible();
  await expect(map.getByRole("img", { name: "Pin Duskport" })).toHaveCount(1);
  await expect(map.getByRole("img", { name: "Region Greenfen" })).toHaveCount(1);
  await map.getByRole("img", { name: "Pin Duskport" }).click();
  await expect(page.getByRole("status").getByRole("link", { name: "Duskport" })).toBeVisible();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(map).not.toHaveAttribute("viewBox", "0 0 1600 1100");
  // A drag that starts on a region pans instead of getting stuck selecting it.
  const before = await map.getAttribute("viewBox");
  const box = (await map.getByRole("img", { name: "Region Greenfen" }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 40, { steps: 5 });
  await page.mouse.up();
  await expect(map).not.toHaveAttribute("viewBox", before!);

  await page.goto("/dev/m5/players");
  const shares = page.getByRole("region", { name: "Share maps with players" });
  await expect(shares.getByRole("listitem").filter({ hasText: "The Shattered Coast" })).toContainText("Players can see");
  await expect(shares.getByRole("button", { name: "Share" })).toHaveCount(1);
});

test("character sheet: D&D Beyond layout with Actions in the middle and side columns (Carter, Dec 10)", async ({ page, isMobile }) => {
  await page.goto("/dev/m5/character");
  await expect(page.getByRole("region", { name: "Armor class" })).toContainText("13");
  await expect(page.getByRole("region", { name: "Saving throws" })).toContainText("CHA");
  await expect(page.getByRole("region", { name: "Skills" })).toContainText("Stealth");
  await expect(page.getByRole("region", { name: "Senses" })).toContainText("Passive Perception");
  const actions = page.getByRole("region", { name: "Actions" });
  await expect(actions).toContainText("Eldritch Blast");
  // Filters narrow the list; Spells tab has the DC and the slots.
  await actions.getByRole("button", { name: "Reaction", exact: true }).click();
  await expect(actions).toContainText("Hellish Rebuke");
  await expect(actions).not.toContainText("Actions in combat");
  await actions.getByRole("tab", { name: "Spells" }).click();
  await expect(actions).toContainText("Save DC 13");
  // Mira has spent 1 of her 2 pact slots: tapping the second spends it too.
  const slot = actions.getByRole("button", { name: "Level 2 slot 2" });
  await expect(slot).toHaveAttribute("aria-pressed", "false");
  await slot.click();
  await expect(slot).toHaveAttribute("aria-pressed", "true");
  await expect(actions).toContainText("0 left");
  // HP: damage then heal.
  await page.getByLabel("Amount").fill("5");
  await page.getByRole("button", { name: "Damage" }).click();
  await expect(page.getByLabel("14 of 24 hit points")).toBeVisible();
  // Side columns: search, inventory, notes, features/background tabs.
  await expect(page.getByLabel("Search the wiki")).toBeVisible();
  await expect(page.getByRole("region", { name: "Inventory" })).toBeVisible();
  await page.getByRole("textbox", { name: "Quick notes" }).fill("Brann owes us 5 gp");
  const feats = page.getByRole("region", { name: "Features and background" });
  await expect(feats).toContainText("Pact Magic");
  await feats.getByRole("tab", { name: "Background" }).click();
  await expect(feats).toContainText("Wants");
  // Laptop: side blocks in columns (3 at full width, 2 under the sheet at 1280 px); phone: one column.
  const box = async (name: string) => (await page.getByRole("region", { name }).boundingBox())!;
  const [inv, act, ft] = [await box("Inventory"), await box("Actions"), await box("Features and background")];
  if (isMobile) expect(inv.x).toBeCloseTo(act.x, -1);
  else expect(inv.width + ft.width).toBeLessThan(act.width * 2.2); // side blocks sit side by side, never full width
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await page.getByRole("link", { name: "Build" }).click();
  await expect(page).toHaveURL(/build=1/);
  await expect(page.getByRole("region", { name: "Build" })).toBeVisible();
});

test("character: a full 5e (2024) sheet that follows species, class and scores (card #493)", async ({ page }) => {
  await page.goto("/dev/m5/character?build=1");
  const combat = page.getByRole("region", { name: "Combat" });
  await expect(combat).toContainText("AC13Leather Armor");
  await expect(combat).toContainText("/ 24");
  await expect(page.getByRole("region", { name: "Spells" })).toContainText("Save DC 13");
  await expect(page.getByRole("region", { name: "Spells" })).toContainText("Fire Bolt"); // from the Infernal legacy
  const rail = page.getByRole("region", { name: "Abilities and saving throws" });
  await expect(rail).toContainText("Proficiency bonus +2");

  // Tap Stealth's dot: proficient adds +2 to its +2.
  const stealth = page.getByRole("listitem").filter({ hasText: /^Stealth/ });
  await expect(stealth).toContainText("+2");
  await stealth.getByRole("button").click();
  await expect(stealth).toContainText("+4");

  // A new score changes the modifier, the save and the spell DC.
  await page.getByLabel("Charisma score").fill("18");
  await expect(page.getByRole("region", { name: "Spells" })).toContainText("Save DC 14");

  // A new class brings its own saves and hit die.
  await page.getByRole("region", { name: "Build" }).getByLabel("Class", { exact: true }).selectOption("fighter");
  await expect(combat).toContainText("3d10");
  await expect(rail.getByTitle("Proficient (Fighter)")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});
