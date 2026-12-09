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

test("my turn card: four cards, use an option, tracker shows what's left", async ({ page }) => {
  await page.goto("/dev/m5/aids");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const action = page.getByRole("region", { name: "Action", exact: true });
  await expect(action).toContainText("Dodge");
  await expect(page.getByRole("region", { name: "Bonus action" })).toContainText("Bonus-action spell");
  await expect(page.getByRole("region", { name: "Spells" })).toContainText("Slots: 2 × level 2");
  const rp = page.getByRole("region", { name: "Roleplay card" });
  await expect(rp.getByRole("listitem")).toHaveCount(3);
  await expect(rp).toContainText("deep water");
  // Tap an option, read the rule, use it: the card and the tracker both count it.
  await action.getByRole("button", { name: "Dodge", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Dodge" })).toContainText("disadvantage");
  await page.getByRole("button", { name: "Use it" }).click();
  await expect(action.getByLabel("0 of 1 left")).toBeVisible();
  const turn = page.getByRole("region", { name: "This turn" });
  await expect(turn.getByRole("list", { name: "Used this turn" })).toContainText("Dodge");
  // A second action is refused until a feature adds one.
  await action.getByRole("button", { name: "Attack", exact: true }).click();
  await expect(page.getByRole("button", { name: "No action left" })).toBeDisabled();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await turn.getByRole("button", { name: /Add one action/ }).click();
  await expect(action.getByLabel("1 of 2 left")).toBeVisible();
  // Kept on reload, cleared by a new turn.
  await page.reload();
  await expect(turn.getByRole("list", { name: "Used this turn" })).toContainText("Dodge");
  await turn.getByRole("button", { name: "Start a new turn" }).click();
  await expect(action.getByLabel("1 of 1 left")).toBeVisible();
  // An extra added by mistake can be cleared on its own.
  await turn.getByRole("button", { name: /Add one reaction/ }).click();
  await turn.getByRole("button", { name: "Start a new turn" }).click();
  await expect(page.getByRole("region", { name: "Reaction", exact: true }).getByLabel("1 of 1 left")).toBeVisible();
  // A spell can spend any of the three: here a reaction.
  await page.getByRole("region", { name: "Spells" }).getByRole("button", { name: /Hex/ }).click();
  await page.getByRole("dialog", { name: "Hex" }).getByRole("button", { name: "Reaction", exact: true }).click();
  await expect(page.getByRole("region", { name: "Reaction", exact: true }).getByLabel("0 of 1 left")).toBeVisible();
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
