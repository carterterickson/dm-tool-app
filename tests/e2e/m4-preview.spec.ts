import { expect, test, type Page } from "@playwright/test";

// M4 screens on sample data (no database): battle map, TV display, assets.
// The TV is a second page in the same browser, linked by BroadcastChannel like the real thing.

const tvTokens = (tv: Page) => tv.locator('svg[aria-label="Battle map"] g[aria-label]').evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));

test("battle map on the TV: only revealed, visible tokens; fog reveals reach the TV", async ({ context, page }) => {
  await page.goto("/dev/m4/map");
  const tv = await context.newPage();
  await tv.goto("/tv");
  await expect(tv.getByRole("heading", { name: "Waiting for the DM" })).toBeVisible();

  await page.getByLabel("Show this map on the TV").check();
  const frame = tv.locator('svg[aria-label="Battle map"] image').first();
  await expect(frame).toHaveAttribute("href", /^blob:/);
  // Goblin Warrior 2 stands under fog and the Ogre is hidden: neither reaches the TV.
  expect(await tvTokens(tv)).toEqual(["Rook", "Mira", "Goblin Warrior 1"]);

  // Reveal the room with Goblin Warrior 2 using the box tool.
  const before = await frame.getAttribute("href");
  await pickTool(page, "Box");
  const map = page.getByRole("application", { name: "Battle map" });
  const box = (await map.boundingBox())!;
  const vb = await map.evaluate((el: SVGSVGElement) => {
    const m = el.getScreenCTM()!;
    const p = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(m);
    return { a: p(13 * 70, 2 * 70), b: p(20 * 70, 7 * 70) };
  });
  expect(box.width).toBeGreaterThan(100);
  await page.mouse.move(vb.a.x + 2, vb.a.y + 2);
  await page.mouse.down();
  await page.mouse.move(vb.b.x - 2, vb.b.y - 2, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => frame.getAttribute("href")).not.toBe(before);
  await expect.poll(() => tvTokens(tv)).toEqual(["Rook", "Mira", "Goblin Warrior 1", "Goblin Warrior 2"]);

  // Unhide the ogre: it appears on the TV.
  await page.getByRole("button", { name: /^Ogre/ }).click();
  await page.getByLabel("Hidden from players").uncheck();
  await expect.poll(() => tvTokens(tv)).toContain("Ogre");
});

test("TV controls: title card, initiative without HP numbers, blackout", async ({ context, page }) => {
  await page.goto("/dev/m4/map");
  const tv = await context.newPage();
  await tv.goto("/tv");
  await page.getByLabel("Title card text").fill("The Mill Cellars");
  await page.getByRole("button", { name: "Show title card" }).click();
  await expect(tv.getByRole("heading", { name: "The Mill Cellars" })).toBeVisible();

  await page.getByRole("button", { name: "Initiative", exact: true }).click();
  await expect(tv.getByRole("heading", { name: "Round 2" })).toBeVisible();
  await expect(tv.getByText("Mira")).toBeVisible();
  await expect(tv.getByText("Bloodied").first()).toBeVisible();
  await expect(tv.locator("main")).not.toContainText("/");

  await page.getByRole("button", { name: "Blackout" }).click();
  await expect(tv.getByLabel("Blackout")).toBeVisible();
});

test("battle map: add a token, measure, and place it on the grid", async ({ page }) => {
  await page.goto("/dev/m4/map");
  await page.getByLabel("Token name").fill("Bandit Captain");
  await page.getByLabel("Token size").selectOption("medium");
  await page.getByRole("button", { name: "Add token" }).click();
  await expect(page.getByRole("img", { name: "Token Bandit Captain" })).toBeVisible();

  await pickTool(page, "Measure");
  const map = page.getByRole("application", { name: "Battle map" });
  const pts = await map.evaluate((el: SVGSVGElement) => {
    const m = el.getScreenCTM()!;
    const p = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(m);
    return { a: p(3 * 70 + 35, 3 * 70 + 35), b: p(9 * 70 + 35, 5 * 70 + 35) };
  });
  await page.mouse.move(pts.a.x, pts.a.y);
  await page.mouse.down();
  await page.mouse.move(pts.b.x, pts.b.y, { steps: 3 });
  // 6 squares across, 2 down: 30 ft under the 2024 rules.
  await expect(map.getByRole("status")).toHaveText("30 ft");
  await page.mouse.up();
});

test("assets: upload, auto-tags from the file name, search, link to lore", async ({ page }) => {
  await page.goto("/dev/m4/assets");
  await expect(page.getByLabel("Storage used")).toContainText("of 1.00 GB");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.getByRole("button", { name: "+ Add files" }).click();
  await page.getByLabel("Choose files").setInputFiles({ name: "Forest_Ambush_30x20.png", mimeType: "image/png", buffer: png });
  await expect(page.getByLabel("Tags for Forest Ambush 30x20")).toHaveValue("forest, ambush, 30x20");
  await page.getByRole("button", { name: "Import 1" }).click();
  await expect(page.getByLabel("Add assets")).toContainText("Imported");
  await page.getByLabel("Search assets").fill("ambush");
  const list = page.getByLabel("Asset list");
  await expect(list.getByRole("button")).toHaveCount(1);
  await expect(list).toContainText("forest, ambush, 30x20");

  await page.getByLabel("Search assets").fill("");
  await list.getByRole("button", { name: /Brann Kettle/ }).click();
  await page.getByLabel("Find lore to link").fill("brann");
  await page.getByRole("button", { name: /^Brann Kettle npc/ }).click();
  await expect(page.getByLabel("Linked lore")).toContainText("Brann Kettle · portrait");
});

test("assets: changing 'skip extra copies' after an import never re-imports a file", async ({ page }) => {
  await page.goto("/dev/m4/assets");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.getByRole("button", { name: "+ Add files" }).click();
  await page.getByLabel("Choose files").setInputFiles([
    { name: "Keep_Gridless.png", mimeType: "image/png", buffer: png },
    { name: "Keep_Gridded.png", mimeType: "image/png", buffer: png },
  ]);
  await page.getByRole("button", { name: "Import 1" }).click();
  await expect(page.getByLabel("Add assets")).toContainText("Imported");
  await page.getByLabel("Skip extra copies of the same map").uncheck();
  await expect(page.getByRole("button", { name: "Import 1" })).toBeVisible();
  await expect(page.getByLabel("Import Keep Gridless")).toBeDisabled();
});

test("assets: a failed import row can be fixed and retried", async ({ page }) => {
  await page.goto("/dev/m4/assets");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.getByRole("button", { name: "+ Add files" }).click();
  await page.getByLabel("Choose files").setInputFiles([
    { name: "Flaky_Bridge.png", mimeType: "image/png", buffer: png },
    { name: "Calm_Lake.png", mimeType: "image/png", buffer: png },
  ]);
  await page.getByRole("button", { name: "Import 2" }).click();
  await expect(page.getByLabel("Add assets")).toContainText("Network hiccup");
  await expect(page.getByLabel("Name of Flaky_Bridge.png")).toBeEnabled();
  await page.getByLabel("Name of Flaky_Bridge.png").fill("Old Bridge");
  await page.getByRole("button", { name: "Import 1" }).click();
  await expect(page.getByLabel("Add assets")).toContainText("Imported 1 of 1.");
  await expect(page.getByLabel("Import Old Bridge")).toBeDisabled();
});

/** Phones pick a map tool from one dropdown; laptops have the grouped tool bar. */
async function pickTool(page: Page, label: string) {
  const bar = page.getByRole("toolbar", { name: "Map tools" });
  if (await bar.isVisible()) await bar.getByRole("button", { name: label, exact: true }).click();
  else {
    const pick = page.getByLabel("Tool", { exact: true });
    await pick.scrollIntoViewIfNeeded();
    await pick.selectOption({ label });
  }
}

test("pushing initiative from the map page replaces the live map on the TV", async ({ context, page }) => {
  await page.goto("/dev/m4/map");
  const tv = await context.newPage();
  await tv.goto("/tv");
  await page.getByLabel("Show this map on the TV").check();
  await expect(tv.locator('svg[aria-label="Battle map"]')).toBeVisible();
  await page.getByRole("button", { name: "Initiative", exact: true }).click();
  await expect(tv.getByRole("heading", { name: "Round 2" })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(tv.getByRole("heading", { name: "Round 2" })).toBeVisible();
  await expect(page.getByLabel("Show this map on the TV")).not.toBeChecked();
});

test("rooms reveal in one click on the TV, and drawings show unless DM only", async ({ context, page }) => {
  await page.goto("/dev/m4/map");
  const tv = await context.newPage();
  await tv.goto("/tv");
  await page.getByLabel("Show this map on the TV").check();
  const frame = tv.locator('svg[aria-label="Battle map"] image').first();
  await expect(frame).toHaveAttribute("href", /^blob:/);
  const before = await frame.getAttribute("href");
  await page.getByRole("button", { name: "Reveal 2. Barrel store" }).click();
  await expect(page.getByRole("button", { name: "Hide 2. Barrel store" })).toBeVisible();
  await expect.poll(() => frame.getAttribute("href")).not.toBe(before);
  await expect.poll(() => tvTokens(tv)).toContain("Goblin Warrior 2");

  // The sample path line is shared; a DM-only note is not.
  await expect(tv.locator('svg[aria-label="Battle map"] polyline')).toHaveCount(1);
  await pickTool(page, "Draw");
  await page.getByRole("button", { name: "Text" }).click();
  await page.getByLabel("Text to place").fill("Trapdoor");
  await page.getByLabel("DM only").check();
  const map = page.getByRole("application", { name: "Battle map" });
  const p = await map.evaluate((el: SVGSVGElement) => {
    const q = new DOMPoint(5 * 70, 5 * 70).matrixTransform(el.getScreenCTM()!);
    return { x: q.x, y: q.y };
  });
  await page.mouse.click(p.x, p.y);
  await expect(map.getByText("Trapdoor")).toBeVisible();
  await page.waitForTimeout(300);
  await expect(tv.getByText("Trapdoor")).toHaveCount(0);
});

test("hex grid: switch the map to hexes", async ({ page }) => {
  await page.goto("/dev/m4/map");
  await page.getByText("Map setup").click();
  await page.getByLabel("Grid type").selectOption("hex");
  await expect(page.locator('[data-grid="hex"]')).toHaveCount(1);
});

test("token maker: crop a portrait into a round token linked to the same NPC", async ({ page }) => {
  await page.goto("/dev/m4/assets");
  await page.getByLabel("Asset list").getByRole("button", { name: /Ysolde Varn/ }).click();
  await page.getByRole("button", { name: "Make token or portrait" }).click();
  await page.getByLabel("Zoom").fill("2");
  await page.getByRole("button", { name: "foe border" }).click();
  await page.getByRole("button", { name: "Save token" }).click();
  const detail = page.getByRole("complementary", { name: /Asset Ysolde Varn token/ });
  await expect(detail.getByLabel("Linked lore")).toContainText("Ysolde Varn · token");
  await page.getByRole("button", { name: "Faces" }).click();
  await expect(page.getByLabel("Faces")).toContainText("Ysolde Varn");
});

test("map tokens show their art, and new tokens can pick art", async ({ page }) => {
  await page.goto("/dev/m4/map");
  await expect(page.getByRole("img", { name: "Token Mira (their turn)" }).locator("image")).toHaveCount(1);
  await page.getByLabel("Token art").selectOption({ label: "Brann Kettle (token)" });
  await expect(page.getByLabel("Token name")).toHaveValue("Brann Kettle");
  await page.getByRole("button", { name: "Add token" }).click();
  await expect(page.getByRole("img", { name: "Token Brann Kettle" }).locator("image")).toHaveCount(1);
});

test("handouts: write a broadsheet, preview it, reveal it on the TV", async ({ context, page }) => {
  await page.goto("/dev/m4/handouts");
  const tv = await context.newPage();
  await tv.goto("/tv");
  await page.getByRole("button", { name: "New handout" }).click();
  await page.getByRole("textbox", { name: "Title" }).fill("Goblins Seen in the Marsh");
  await page.getByRole("button", { name: "Broadsheet" }).click();
  await page.getByLabel(/^Text/).fill("Fishermen report lights among the reeds.\n\nThe Guild offers a bounty.");
  await page.getByLabel("Delivers clue or secret").selectOption({ label: "Marrow is alive (clue)" });
  await expect(page.getByRole("article", { name: "Handout Goblins Seen in the Marsh" })).toContainText("The Duskport Crier");
  const giveTo = page.getByRole("group", { name: "Give to" });
  await giveTo.getByRole("button", { name: "TV", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "marked found" })).toBeVisible();
  await expect(tv.getByRole("article", { name: "Handout Goblins Seen in the Marsh" })).toContainText("lights among the reeds");
  await expect(page.getByLabel("Handout list")).toContainText("Goblins Seen in the Marsh");
});

// Usage test pick (Dec 10): one Give to row for letters and files: party phones, one player, TV, print.
test("handouts: one Give to row sends a letter or a file to phones, and takes it back", async ({ page }) => {
  await page.goto("/dev/m4/handouts");
  await page.getByLabel("Handout list").getByRole("button", { name: "A letter sealed in black wax" }).click();
  const giveTo = page.getByRole("group", { name: "Give to" }).filter({ visible: true });
  await expect(giveTo.getByRole("button", { name: "Print" })).toBeVisible();
  await giveTo.getByRole("button", { name: "Party phones" }).click();
  await expect(giveTo.getByRole("status")).toHaveText("On the party's phones");
  await giveTo.getByLabel("One player").selectOption({ label: "Mara" });
  await giveTo.getByRole("button", { name: "Give", exact: true }).click();
  const has = giveTo.getByRole("list", { name: "Who has it" });
  await expect(has).toContainText("The party");
  await expect(has).toContainText("Mara");
  await has.getByRole("listitem").filter({ hasText: "The party" }).getByRole("button", { name: "Take back" }).click();
  await expect(has.getByRole("listitem")).toHaveCount(1);
  // A file from Assets gets the same row, no second Share box.
  await page.getByLabel("Handout list").getByRole("button", { name: /Guild charter/ }).click();
  const fileGive = page.getByRole("region", { name: "File: Guild charter" }).getByRole("group", { name: "Give to" });
  await fileGive.getByRole("button", { name: "Party phones" }).click();
  await expect(fileGive.getByRole("list", { name: "Who has it" })).toContainText("The party");
  await expect(page.getByRole("region", { name: "Share handouts with players" })).toHaveCount(0);
});

test("world map: TV shows only party-visible pins; ruler gives miles and travel days", async ({ context, page }) => {
  await page.goto("/dev/m4/world");
  const tv = await context.newPage();
  await tv.goto("/tv");
  await page.getByLabel("Show this map on the TV").check();
  const tvPins = () => tv.locator('svg[aria-label="Battle map"] g[aria-label^="Pin "]').evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  // The DM secrets pin (Smugglers' cove) never reaches the TV.
  await expect.poll(tvPins).toEqual(["Pin Duskport", "Pin Saltmarsh Mill"]);
  await expect(page.getByRole("img", { name: "Pin Smugglers' cove" })).toBeVisible();

  const map = page.getByRole("application", { name: "World map" });
  const at = (x: number, y: number) =>
    map.evaluate((el: SVGSVGElement, [x, y]) => {
      const p = new DOMPoint(x, y).matrixTransform(el.getScreenCTM()!);
      return { x: p.x, y: p.y };
    }, [x, y] as const);

  // Drop a pin: it shows on the TV until the DM marks it DM only.
  await page.getByRole("button", { name: "Pin", exact: true }).click();
  const p = await at(1500, 500);
  await page.mouse.click(p.x, p.y);
  await page.getByLabel("Label").fill("Old watchtower");
  await expect.poll(tvPins).toContain("Pin Old watchtower");
  await page.getByLabel("Who can see it").selectOption("dm");
  await expect.poll(tvPins).toEqual(["Pin Duskport", "Pin Saltmarsh Mill"]);

  // Ruler from Duskport to the mill: 480 × 120 px at 6 miles per 100 px ≈ 30 miles.
  await page.getByRole("button", { name: "Ruler", exact: true }).click();
  const a = await at(520, 1120);
  const b = await at(1000, 1240);
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await expect(page.getByRole("status", { name: "Distance" })).toHaveText(/^(29|30) miles · 1.2 days on foot/);
});

test("TV on another device: pair by code, then the fogged map arrives over the wire", async ({ context, page }) => {
  // ?wire=local makes the TV act like a separate device: only the paired wire reaches it.
  const tv = await context.newPage();
  await tv.goto("/tv?wire=local");
  const code = (await tv.getByLabel("Pairing code").locator("span").textContent())!;
  expect(code).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/);

  await page.goto("/dev/m4/map");
  await page.getByLabel("Show this map on the TV").check();
  // Not paired yet: the TV keeps waiting.
  await page.waitForTimeout(500);
  await expect(tv.getByRole("heading", { name: "Waiting for the DM" })).toBeVisible();

  await page.getByLabel(/TV on another device/).fill(code.toLowerCase());
  await page.getByRole("button", { name: "Connect" }).click();
  await expect(page.getByLabel("Paired TV")).toContainText(code);
  const frame = tv.locator('svg[aria-label="Battle map"] image').first();
  await expect(frame).toHaveAttribute("href", /^blob:/);
  expect(await tvTokens(tv)).toEqual(["Rook", "Mira", "Goblin Warrior 1"]);

  // The pairing sticks: a reloaded TV says hello and gets the map back.
  await tv.reload();
  await expect(tv.locator('svg[aria-label="Battle map"] image').first()).toHaveAttribute("href", /^blob:/);
});

test("dungeon: reveal a room from its card, and walking into a room reveals it on the open map and TV", async ({ context, page }) => {
  const map = await context.newPage();
  await map.goto("/dev/m4/map");
  const tv = await context.newPage();
  await tv.goto("/tv");
  await map.getByLabel("Show this map on the TV").check();
  const frame = tv.locator('svg[aria-label="Battle map"] image').first();
  await expect(frame).toHaveAttribute("href", /^blob:/);

  await page.goto("/dev/m4/dungeon");
  const shrine = page.getByRole("article", { name: "Room 3. Shrine" });
  await expect(shrine.getByText("Under fog")).toBeVisible();
  let before = await frame.getAttribute("href");
  await shrine.getByRole("button", { name: "Reveal on map" }).click();
  await expect(shrine.getByText("Players can see it")).toBeVisible();
  await expect.poll(() => frame.getAttribute("href")).not.toBe(before);

  // Room 2 is not linked yet: take the suggested area, then mark it explored.
  const store = page.getByRole("article", { name: "Room 2. Barrel store" });
  await expect(store.getByText("Trap: Tar barrel")).toBeVisible();
  await store.getByRole("button", { name: "Use “2. Barrel store”" }).click();
  before = await frame.getAttribute("href");
  await store.getByRole("button", { name: "Explored", exact: true }).click();
  await expect(store.getByText("Players can see it")).toBeVisible();
  await expect.poll(() => frame.getAttribute("href")).not.toBe(before);
  // The two goblins in the barrel store now show on the TV.
  await expect.poll(() => tvTokens(tv)).toContain("Goblin Warrior 2");

  // Alarm and wandering monsters.
  await page.getByRole("button", { name: "Raise alarm" }).click();
  await expect(page.getByRole("img", { name: "Alarm 2/6" })).toBeVisible();
  await page.getByRole("button", { name: "Roll wandering monster" }).click();
  await expect(page.getByRole("status", { name: "Wandering monster" })).toContainText(/Rolled \d of 4/);

  await page.getByLabel("New room name").fill("Smugglers' dock");
  await page.getByRole("button", { name: "Add room" }).click();
  await expect(page.getByRole("article", { name: "Room 6. Smugglers' dock" })).toBeVisible();
});

test("place pages list their maps with links and unlink buttons", async ({ page }) => {
  await page.goto("/dev/m4/place");
  const s = page.getByRole("region", { name: "Maps of this place" });
  await expect(s.getByRole("link", { name: "Duskport docks" })).toBeVisible();
  await expect(s.getByRole("button", { name: "Unlink Drowned Eel taproom" })).toBeVisible();
  await expect(s.getByLabel("Link a map")).toContainText("The Shattered Coast");
});

test("the party marker follows the campaign's current place", async ({ page }) => {
  const mill = "00000000-0000-4000-8000-000000000022";
  await page.goto(`/dev/m4/world?follow=${mill}`);
  const marker = page.getByRole("img", { name: "Party", exact: true }).locator("circle");
  // The sample marker starts at (760, 1210); the current place is Saltmarsh Mill at (1000, 1240).
  await expect(marker).toHaveAttribute("cx", "1000");
  // Dropping the marker on a linked pin makes that place current.
  await page.getByRole("toolbar", { name: "World map tools" }).getByRole("button", { name: "Party", exact: true }).click();
  await page.getByRole("img", { name: "Pin Duskport" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Current place set to" })).toContainText("00000000-0000-4000-8000-000000000020");
  await expect(marker).toHaveAttribute("cx", "520");
});

test("a place page marks where the party is", async ({ page }) => {
  await page.goto("/dev/m4/place");
  const s = page.getByRole("region", { name: "Party location" });
  await expect(s.getByText("The party is here")).toHaveCount(1);
  await s.getByRole("button", { name: "Move the party here" }).click();
  await expect(s.getByText("The party is here")).toHaveCount(2);
});

test("world map: a pin shows its key info, and full window hides the side panel until Esc", async ({ page }) => {
  await page.goto("/dev/m4/world");
  await page.getByRole("button", { name: "Duskport" }).click();
  const about = page.getByRole("region", { name: "About Duskport" });
  await expect(about.getByRole("link", { name: "Open page" })).toBeVisible();
  await page.getByRole("button", { name: "← All pins" }).click();
  await expect(page.getByRole("region", { name: "Places on this map" })).toBeVisible();

  await page.getByRole("button", { name: "Full window" }).click();
  await expect(page.getByRole("region", { name: "Places on this map" })).toBeHidden();
  await page.getByRole("img", { name: "Pin Saltmarsh Mill" }).click();
  await expect(page.getByRole("region", { name: "About Saltmarsh Mill" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Full window" })).toBeVisible();
  await expect(page.getByRole("region", { name: "About Saltmarsh Mill" })).toBeVisible();
});

test("map gallery: starts on the world, opens down a level per click, search lists everything", async ({ page }) => {
  await page.goto("/dev/m4/maps");
  const main = page.getByRole("main");
  await expect(main.getByRole("region", { name: "Aldmere, the known world", exact: true })).toBeVisible();
  await expect(main.getByRole("list", { name: "Regions in Aldmere, the known world" })).toContainText("The Shattered Coast");
  await expect(main.getByRole("list", { name: "Not placed on a bigger map yet" })).toContainText("Salt road ambush");
  await main.getByRole("link", { name: /The Shattered Coast/ }).click();
  await expect(page).toHaveURL(/in=coast/);
  await expect(main.getByRole("region", { name: "The Shattered Coast", exact: true })).toBeVisible();
  await expect(main.getByRole("navigation", { name: "Map path" })).toContainText("Aldmere, the known world");
  await expect(main.getByRole("list", { name: /Cities, towns and villages in/ })).toContainText("Saltmere town");
  await main.getByRole("link", { name: /Saltmere town/ }).click();
  // A taproom has nothing inside it, so it opens the map itself.
  await expect(main.getByRole("link", { name: /Drowned Eel taproom/ })).toHaveAttribute("href", "/dev/m4/eel");
  await page.getByLabel("Search maps").fill("salt");
  const heads = main.getByRole("heading", { level: 2 });
  await expect(heads).toHaveText([/^Cities, towns and villages/, /^Buildings and sites/]);
});

test("TV atmosphere: weather follows the title card and changes live", async ({ context, page }) => {
  await page.goto("/dev/m4/map");
  const tv = await context.newPage();
  await tv.goto("/tv");
  await page.getByRole("group", { name: "Weather on the TV" }).getByRole("button", { name: "Fog" }).click();
  await page.getByLabel("Title card text").fill("The Drowned Eel");
  await page.getByRole("button", { name: "Show title card" }).click();
  await expect(tv.getByRole("heading", { name: "The Drowned Eel" })).toBeVisible();
  await expect(tv.locator('[data-weather="fog"]')).toHaveCount(1);
  // Switching the weather re-sends the card that's showing.
  await page.getByRole("group", { name: "Weather on the TV" }).getByRole("button", { name: "Embers" }).click();
  await expect(tv.locator('[data-weather="embers"]')).toHaveCount(1);
  await page.getByRole("group", { name: "Weather on the TV" }).getByRole("button", { name: "Clear" }).click();
  await expect(tv.locator("[data-weather]")).toHaveCount(0);
});

test("TV, 1-inch squares picked: follows the middle of the DM's map and shows a TV box (#434)", async ({ context, page, isMobile }) => {
  await page.goto("/dev/m4/map");
  const tv = await context.newPage();
  await tv.addInitScript(() => {
    localStorage.setItem("dm-tool-tv-ppi", "96");
    localStorage.setItem("dm-tool-tv-true-size", "1");
  });
  await tv.goto("/tv");
  // The DM's page in front, the TV behind it (new headless Chrome hides background tabs).
  await page.bringToFront();
  await page.getByLabel("Show this map on the TV").check();
  // Wait on the TV itself: the map reached it, then its size report reached the DM's page.
  await expect(tv.locator('svg[aria-label="Battle map"]')).toBeVisible({ timeout: 15_000 });
  await page.getByRole("group", { name: "The TV shows" }).getByRole("button", { name: "1-inch squares" }).click();
  await expect(page.getByRole("status").filter({ hasText: "One square is one inch on the TV" })).toBeVisible({ timeout: 15_000 });
  const map = page.getByRole("application", { name: "Battle map" });
  await expect(map.locator('g[aria-label="What the TV shows"]')).toHaveCount(1);

  const tvMid = async () => {
    const vb = (await tv.locator('svg[aria-label="Battle map"]').getAttribute("viewBox"))!.split(" ").map(Number);
    return { x: Math.round(vb[0] + vb[2] / 2), y: Math.round(vb[1] + vb[3] / 2) };
  };
  const dmMid = () =>
    map.evaluate((el: SVGSVGElement) => {
      const v = el.viewBox.baseVal;
      return { x: Math.round(v.x + v.width / 2), y: Math.round(v.y + v.height / 2) };
    });
  await expect.poll(tvMid).toEqual(await dmMid());

  // Zoom in near a corner: the middle of the DM's view moves, and the TV follows it (mouse wheel: laptop only).
  if (isMobile) return;
  const before = await dmMid();
  const box = (await map.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.15, box.y + box.height * 0.2);
  await page.mouse.wheel(0, -400);
  await expect.poll(dmMid).not.toEqual(before);
  await expect.poll(tvMid).toEqual(await dmMid());
});

test("TV shows what the DM sees, and players see Measure, Spell area and Ping (#515)", async ({ context, page, isMobile }) => {
  test.skip(isMobile, "Drag-to-measure and the wheel are checked on the laptop.");
  await page.goto("/dev/m4/map");
  const tv = await context.newPage();
  await tv.goto("/tv");
  await page.bringToFront();
  await page.getByLabel("Show this map on the TV").check();
  const tvMap = tv.locator('svg[aria-label="Battle map"]');
  await expect(tvMap).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("group", { name: "The TV shows" }).getByRole("button", { name: "What I see" })).toHaveAttribute("aria-pressed", "true");

  // Zoom and pan the DM's map: the TV shows the same part.
  const map = page.getByRole("application", { name: "Battle map" });
  const box = (await map.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
  await page.mouse.wheel(0, -500);
  const dmView = () => map.evaluate((el: SVGSVGElement) => { const v = el.viewBox.baseVal; return [v.x, v.y, v.width, v.height].map(Math.round); });
  const tvView = async () => (await tvMap.getAttribute("viewBox"))!.split(" ").map((n) => Math.round(Number(n)));
  await expect.poll(tvView).toEqual(await dmView());

  // Measure: the ruler and its distance reach the TV and stay after letting go.
  await page.getByRole("toolbar", { name: "Map tools" }).getByRole("button", { name: "Measure" }).click();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 5 });
  await page.mouse.up();
  await expect(tv.locator('[data-tv-mark="measure"] text')).toHaveText(/\d+ ft/);
  // Another tool dismisses it; coming back to Measure doesn't bring it back (Codex review on PR #538).
  await page.getByRole("toolbar", { name: "Map tools" }).getByRole("button", { name: "Move" }).click();
  await expect(tv.locator('[data-tv-mark="measure"]')).toHaveCount(0);
  await page.getByRole("toolbar", { name: "Map tools" }).getByRole("button", { name: "Measure" }).click();
  await page.waitForTimeout(300);
  await expect(tv.locator('[data-tv-mark="measure"]')).toHaveCount(0);

  // Spell area.
  await page.getByRole("toolbar", { name: "Map tools" }).getByRole("button", { name: "Spell area" }).click();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.45, { steps: 4 });
  await page.mouse.up();
  await expect(tv.locator('[data-tv-mark="area"]')).toHaveCount(1);
  await expect(tv.locator('[data-tv-mark="measure"]')).toHaveCount(0);

  // Ping.
  await page.getByRole("toolbar", { name: "Map tools" }).getByRole("button", { name: "Ping" }).click();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await expect(tvMap.locator("circle animate").first()).toBeAttached();
  await tv.screenshot({ path: "test-results/tv-rulings.png" });

  // Whole map: the TV ignores the DM's zoom.
  await page.getByRole("group", { name: "The TV shows" }).getByRole("button", { name: "Whole map" }).click();
  await expect.poll(tvView).toEqual([0, 0, ...(await map.evaluate((el: SVGSVGElement) => { const i = el.querySelector("image")!; return [Number(i.getAttribute("width")), Number(i.getAttribute("height"))]; }))]);
});
