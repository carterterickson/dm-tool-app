import { expect, test } from "@playwright/test";

// M6 content in the cockpit: house rules beside combat, random tables, music on initiative.

test("cockpit shows house rules by the tracker, rolls a table, and asks for combat music", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  await page.evaluate(() => {
    (window as unknown as { moods: string[] }).moods = [];
    window.addEventListener("dmtool:mood", (e) => (window as unknown as { moods: string[] }).moods.push((e as CustomEvent).detail.mood));
  });
  const combatTab = page.getByRole("button", { name: "Combat", exact: true });
  if (await combatTab.isVisible()) await combatTab.click();
  await expect(page.getByRole("region", { name: "House rules" })).toContainText("Potions are a bonus action");

  // End the sample fight, add one foe, start a new one: music switches to combat.
  await page.getByRole("button", { name: "End combat" }).click();
  if (await combatTab.isVisible()) await combatTab.click();
  else await page.getByRole("tab", { name: /Combat/ }).click();
  await page.getByLabel("Custom name").fill("Bandit");
  await page.getByLabel("HP", { exact: true }).fill("11");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Start combat" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { moods: string[] }).moods)).toEqual(["combat"]);

  const tools = page.getByRole("button", { name: "Tools" });
  if (await tools.isVisible()) await tools.click();
  const tables = page.getByRole("region", { name: "Treasure tables" });
  await tables.getByLabel("Treasure table").selectOption({ label: "Tavern rumors" });
  await tables.getByRole("button", { name: "Roll 1d3" }).click();
  await expect(tables).toContainText(/1d3 → [123]/);
  await expect(page.getByRole("region", { name: "Music" })).toBeVisible();
});

test("cockpit rolls on the world's random tables and built-ins, and logs the result", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  const tools = page.getByRole("button", { name: "Tools" });
  if (await tools.isVisible()) await tools.click();
  const roller = page.getByRole("region", { name: "Roll a table" });
  const pick = roller.getByLabel("Random table");
  // Helper tables stay out of the list; built-ins are always there.
  await expect(pick.locator("option", { hasText: "Dock names" })).toHaveCount(0);
  expect(await pick.locator("optgroup[label='Built in'] option").count()).toBeGreaterThan(3);
  await pick.selectOption({ label: "Dockside encounters" });
  await roller.getByRole("button", { name: "Roll on table" }).click();
  const result = roller.getByTestId("cockpit-roll-result");
  await expect(result).toHaveText(/^(Maren|Tobin), a net-mender, wants news$|^A gull steals something shiny$/);
  await roller.getByRole("button", { name: "Add to log" }).click();
  await expect(roller.getByRole("button", { name: "In the log" })).toBeDisabled();
  const notes = page.getByRole("button", { name: "Notes", exact: true });
  if (await notes.isVisible()) await notes.click();
  else await page.getByRole("tab", { name: /Notes/ }).click();
  await expect(page.getByRole("list", { name: "Session log" })).toContainText("Dockside encounters:");
});

test("table mode: dim, high contrast and large text, remembered on reload", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  const cockpit = page.getByTestId("cockpit");
  await page.getByLabel("Display settings").click();
  const modes = page.getByRole("group", { name: "Table display" });
  const bg = () => cockpit.evaluate((el) => getComputedStyle(el).backgroundColor);
  await modes.getByRole("button", { name: "High contrast" }).click();
  await expect.poll(bg).toBe("rgb(0, 0, 0)");
  await modes.getByRole("button", { name: "Large text" }).click();
  await expect(modes.getByRole("button", { name: "Large text" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await page.getByLabel("Display settings").click();
  await expect(page.getByRole("group", { name: "Table display" }).getByRole("button", { name: "High contrast" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(bg).toBe("rgb(0, 0, 0)");
  await page.getByRole("group", { name: "Table display" }).getByRole("button", { name: "Dim" }).click();
  await expect.poll(bg).toBe("rgb(11, 9, 7)");
});

test("pinned NPC shows a roleplay card: how to say the name, lines, pressure and what they know", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  await page.getByRole("navigation", { name: "Run screen panes" }).getByRole("button", { name: "Lore" }).click();
  await page.getByLabel("Search lore and rules").fill("Ysolde");
  await page.getByLabel("Search lore and rules").press("Enter");
  const card = page.getByLabel("Roleplay");
  await expect(card).toContainText("Say it: ee-SOLD VARN");
  await expect(card).toContainText("“Papers first, then excuses.”");
  await expect(card).toContainText("Bargains, then calls the watch");
  await expect(card.getByRole("link", { name: /set the fire/ })).toBeVisible();
});

test("NPC attitude meter: warmer logs the change to session notes", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  await page.getByRole("navigation", { name: "Run screen panes" }).getByRole("button", { name: "Lore" }).click();
  await page.getByLabel("Search lore and rules").fill("Ysolde");
  await page.getByLabel("Search lore and rules").press("Enter");
  const meter = page.getByRole("group", { name: "Ysolde Varn's attitude" });
  await expect(meter).toContainText("wary");
  await meter.getByRole("button", { name: "Warmer" }).click();
  await expect(meter).toContainText("neutral");
  const notes = page.getByRole("button", { name: "Notes", exact: true });
  if (await notes.isVisible()) await notes.click();
  else await page.getByRole("tab", { name: /Notes/ }).click();
  await expect(page.getByText(/feels neutral toward the party \(was wary\)/)).toBeVisible();
});

test("a secret revealed this session drops off the NPC's Knows line", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  const agenda = page.getByRole("button", { name: "Agenda", exact: true });
  if (await agenda.isVisible()) await agenda.click();
  const secret = page.locator("div").filter({ hasText: /^Ysolde set the fire/ }).first();
  await secret.getByRole("button", { name: "Revealed…" }).click();
  await secret.getByText("Rook").click();
  await secret.getByRole("button", { name: "Reveal to Rook" }).click();
  await page.getByRole("navigation", { name: "Run screen panes" }).getByRole("button", { name: "Lore" }).click();
  await page.getByLabel("Search lore and rules").fill("Ysolde");
  await page.getByLabel("Search lore and rules").press("Enter");
  const card = page.getByLabel("Roleplay");
  await expect(card).toContainText("Say it: ee-SOLD VARN");
  await expect(card.getByRole("link", { name: /set the fire/ })).toHaveCount(0);
});

test("scene focus: Now card moves to the next scene, panes switch with number keys", async ({ page, isMobile }) => {
  await page.goto("/dev/m1/cockpit");
  const now = page.getByRole("region", { name: "Now" });
  await expect(now.getByRole("heading", { name: "Bargain at the Drowned Eel" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Up next" })).toContainText("Ash on the water");
  await now.getByRole("button", { name: "Done, next scene" }).click();
  await expect(now.getByRole("heading", { name: "Ash on the water" })).toBeVisible();
  // The scene list stays in step with the Now card.
  const panes = page.getByRole("navigation", { name: "Run screen panes" });
  await panes.getByRole("button", { name: "Scene" }).click();
  await expect(page.getByRole("listitem", { name: "Scene: Bargain at the Drowned Eel" })).toContainText("played");
  if (!isMobile) {
    await page.keyboard.press("4");
    await expect(panes.getByRole("button", { name: "Notes" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("list", { name: "Session log" })).toBeVisible();
    // The quick-tools rail keeps the note box on screen whatever pane is open.
    const rail = page.getByRole("complementary", { name: "Quick tools" });
    await expect(rail.getByLabel("Quick note")).toBeVisible();
    await expect(rail.getByRole("group", { name: "In-world clock" })).toBeVisible();
    await expect(rail.getByLabel("Dice formula")).toHaveCount(0);
  }
});

test("only the chosen pane shows, even on a wide screen", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dev/m1/cockpit");
  const panes = page.getByRole("navigation", { name: "Run screen panes" });
  // Retry until hydrated: a click before React attaches its listener does nothing.
  await expect(async () => {
    await panes.getByRole("button", { name: "Agenda" }).click();
    await expect(page.getByRole("region", { name: "Agenda" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await panes.getByRole("button", { name: "Combat" }).click();
  await expect(page.getByRole("region", { name: "Agenda" })).toBeHidden();
  await panes.getByRole("button", { name: "Tools" }).click();
  await expect(page.getByRole("region", { name: "Roll a table" })).toBeVisible();
  await panes.getByRole("button", { name: "Lore" }).click();
  await expect(page.getByRole("region", { name: "Roll a table" })).toBeHidden();
});

test("party strip shows all seven PCs on one row on a laptop", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones scroll the strip sideways");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dev/m1/cockpit-party");
  const chips = page.getByRole("list", { name: "Party" }).getByRole("listitem");
  await expect(chips).toHaveCount(7);
  const tops = await chips.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
});

test("quick-tools sidebar stays on screen while the page scrolls", async ({ page, isMobile }) => {
  test.skip(isMobile, "laptop sidebar");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dev/m1/cockpit");
  await page.getByRole("navigation", { name: "Run screen panes" }).getByRole("button", { name: "Scene" }).click();
  await page.mouse.wheel(0, 1500);
  await page.waitForTimeout(200);
  const box = await page.getByRole("complementary", { name: "Quick tools" }).boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(60);
  expect(box!.y).toBeLessThan(120);
});

test("sidebar: quick note on top, then a Time card with the table timer and in-world clock; header has no timer", async ({ page, isMobile }) => {
  test.skip(isMobile, "laptop sidebar");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dev/m1/cockpit");
  const rail = page.getByRole("complementary", { name: "Quick tools" });
  const note = await rail.getByLabel("Quick note").boundingBox();
  const time = rail.getByRole("region", { name: "Time" });
  await expect(time.getByLabel("Session timer")).toBeVisible();
  await expect(time.getByRole("group", { name: "In-world clock" })).toBeVisible();
  expect((await time.boundingBox())!.y).toBeGreaterThan(note!.y);
  await expect(page.getByLabel("Session timer")).toHaveCount(1);
});

test("End session sits in the cockpit header and asks before ending", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  await page.getByText("End session", { exact: true }).click();
  await expect(page.getByText("End the session and start the cooldown?")).toBeVisible();
  await expect(page.getByRole("button", { name: "End and cool down" })).toBeVisible();
  // Started by accident: discard without saving.
  await expect(page.getByRole("button", { name: "Discard this run" })).toBeVisible();
});

test("the display settings gear sits to the right of Off-script!", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  const gear = await page.getByLabel("Display settings").boundingBox();
  const off = await page.getByRole("button", { name: /Off-script/ }).boundingBox();
  expect(gear!.x).toBeGreaterThan(off!.x + off!.width - 1);
});

test("links from Run open inside Run, and Back to Run closes them", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  await page.getByRole("navigation", { name: "Run screen panes" }).getByRole("button", { name: "Scene" }).click();
  const before = page.url();
  await page.getByRole("link", { name: "New scene" }).click();
  const viewer = page.getByRole("dialog");
  await expect(viewer).toBeVisible();
  await expect(viewer.locator("iframe")).toHaveAttribute("src", /\/lore\/new\?type=scene.*embed=1/);
  // Same page; the address notes what's open, so the browser's Back closes it (Carter, Dec 3).
  expect(new URL(page.url()).pathname).toBe(new URL(before).pathname);
  await expect(page).toHaveURL(/[?&]view=/);
  await viewer.getByRole("button", { name: "Back to Run", exact: true }).click();
  await expect(viewer).toHaveCount(0);
  await expect(page.getByTestId("cockpit")).toBeVisible();
  expect(page.url()).toBe(before);
});

test("a map opened from Run gets the large view, not a side panel", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones always use the full width");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dev/m1/cockpit");
  await page.getByRole("navigation", { name: "Run screen panes" }).getByRole("button", { name: "Scene" }).click(); // hydrated
  await expect(page.getByRole("button", { name: "Done, next scene" })).toBeVisible();
  // Tests run signed out, so the framed map page would bounce to /login and the view would
  // resize to a panel before we measure. Serve a stub at the map's address so it stays put.
  await page.route("**/w/w1/maps/m1**", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><title>Map</title>" }));
  // What the Ctrl+K palette sends before it navigates: Run keeps the page and opens the map inside.
  const kept = await page.evaluate(
    () => !window.dispatchEvent(new CustomEvent("dmtool:navigate", { detail: { href: "/w/w1/maps/m1" }, cancelable: true })),
  );
  expect(kept).toBe(true);
  await page.locator("iframe").evaluate((f: HTMLIFrameElement) => new Promise((ok) => (f.contentDocument?.readyState === "complete" ? ok(null) : f.addEventListener("load", ok))));
  const box = await page.getByRole("dialog").boundingBox();
  expect(box!.width).toBeGreaterThan(1300);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Esc inside the opened page closes it too", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  await page.getByRole("navigation", { name: "Run screen panes" }).getByRole("button", { name: "Scene" }).click();
  await page.getByRole("link", { name: "New scene" }).click();
  const viewer = page.getByRole("dialog");
  await expect(viewer).toBeVisible();
  const frame = page.frameLocator("iframe");
  await frame.locator("body").waitFor();
  await frame.locator("body").click({ position: { x: 5, y: 5 } });
  // Focus is inside the frame, so the key goes to the framed page, not to Run.
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("IFRAME");
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
});

test("the viewer widens when a link inside it moves on to a map", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones always use the full width");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dev/m1/cockpit");
  // Retry until hydrated: a click before React attaches its listener does nothing.
  await expect(async () => {
    await page.getByRole("navigation", { name: "Run screen panes" }).getByRole("button", { name: "Scene" }).click();
    await expect(page.getByRole("link", { name: "New scene" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByRole("link", { name: "New scene" }).click();
  const viewer = page.getByRole("dialog");
  await page.frameLocator("iframe").locator("body").waitFor();
  await expect.poll(async () => (await viewer.boundingBox())!.width).toBeLessThan(1000);
  // A client navigation inside the frame (what a Next.js link does) to a map.
  await page.locator("iframe").evaluate((f: HTMLIFrameElement) => f.contentWindow!.history.pushState(null, "", "/w/w1/maps/m1"));
  await expect.poll(async () => (await viewer.boundingBox())!.width).toBeGreaterThan(1300);
});

test("before play, Start session sits by Off-script! and asks who's at the table", async ({ page }) => {
  await page.goto("/dev/m1/cockpit/planned");
  await expect(page.getByText("End session", { exact: true })).toHaveCount(0);
  const start = page.getByText("Start session", { exact: true }).first();
  const off = await page.getByRole("button", { name: /Off-script/ }).boundingBox();
  const box = await start.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(off!.x + 1);
  await start.click();
  const who = page.getByRole("dialog", { name: "Who's at the table?" });
  await expect(who.getByRole("group", { name: / attendance$/ })).toHaveCount(3);
  await expect(who.getByRole("group", { name: "Rook attendance" }).getByRole("button", { name: "Here" })).toHaveAttribute("aria-pressed", "true");
  await who.getByRole("group", { name: "Tamsin attendance" }).getByRole("button", { name: "Away" }).click();
  await expect(who.getByRole("button", { name: "Start session" })).toBeVisible();
  // Recording is findable before play (review #341): a Record button. The checkbox remembers the
  // last choice on this laptop and starts unticked the first time (usage test pick, Dec 10).
  await expect(page.getByRole("button", { name: "Record", exact: true })).toBeVisible();
  const rec = who.getByRole("checkbox", { name: "Record the table on this laptop" });
  await expect(rec).not.toBeChecked();
  await rec.check();
  await who.getByRole("button", { name: "Not yet" }).click();
  await page.evaluate(() => localStorage.setItem("dm-tool:record-at-start", "1"));
  await page.reload();
  await page.getByText("Start session", { exact: true }).first().click();
  await expect(page.getByRole("dialog", { name: "Who's at the table?" }).getByRole("checkbox", { name: "Record the table on this laptop" })).toBeChecked();
});

test("NPCs card lists tonight's NPCs, and one opens inside Run", async ({ page, isMobile }) => {
  await page.goto("/dev/m1/cockpit");
  if (isMobile) await page.getByRole("navigation", { name: "Run screen panes" }).getByRole("button", { name: "Tools" }).click();
  const card = page.getByRole("region", { name: "NPCs" });
  await expect(card).toBeVisible();
  const first = card.getByRole("listitem").first().getByRole("link");
  await expect(first).toBeVisible();
  await first.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByTestId("cockpit")).toBeVisible();
});

test("New scene is a button, and the New scene form offers AI ideas that fill it in", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  await page.getByRole("navigation", { name: "Run screen panes" }).getByRole("button", { name: "Scene" }).click();
  const link = page.getByRole("link", { name: "New scene" });
  await expect(link).toHaveClass(/border/);
  await page.goto("/dev/m1/new-scene");
  await page.getByRole("button", { name: "Suggest scenes" }).click();
  const ideas = page.getByRole("list", { name: "Scene ideas" }).getByRole("listitem");
  await expect(ideas).toHaveCount(3);
  await ideas.first().getByRole("button", { name: "Use this" }).click();
  await expect(page.getByRole("textbox", { name: "Name" })).toHaveValue("Ashes at the Eel");
  await expect(ideas.first().getByRole("button", { name: "In the form" })).toBeVisible();
});

test("laptop: the quick-tools sidebar resizes, tucks into a timer strip, and is remembered (#248)", async ({ page }, info) => {
  test.skip(info.project.name !== "laptop", "the sidebar is laptop-only");
  await page.goto("/dev/m1/cockpit");
  await page.evaluate(() => localStorage.removeItem("dmtool:cockpit-rail"));
  await page.reload();
  const aside = page.getByRole("complementary", { name: "Quick tools" });
  const handle = page.getByRole("separator", { name: "Resize sidebar" });
  const start = (await aside.boundingBox())!.width;
  await handle.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect.poll(async () => Math.round((await aside.boundingBox())!.width)).toBe(Math.round(start + 48));

  await page.getByRole("button", { name: "Hide sidebar" }).click();
  await expect.poll(async () => Math.round((await aside.boundingBox())!.width)).toBeLessThan(80);
  await expect(aside.getByLabel("Quick note")).toBeHidden();
  await page.reload();
  await expect(page.getByRole("button", { name: "Show sidebar" })).toBeVisible();
  await page.getByRole("button", { name: "Show sidebar" }).click();
  await expect(aside.getByLabel("Quick note")).toBeVisible();
});
