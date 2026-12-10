import { expect, test } from "@playwright/test";

// M6 worldbuilding screens on sample data (no database).

test("peoples: the name generator makes new names and saves one", async ({ page }) => {
  await page.goto("/dev/m6/peoples");
  await expect(page.getByRole("heading", { name: "Peoples" })).toBeVisible();
  const list = page.getByRole("list", { name: "Generated names" });
  await expect(list.locator("li")).toHaveCount(8);
  const first = await list.locator("li").first().locator("span").first().textContent();
  await page.getByRole("button", { name: "New names" }).click();
  await expect(list.locator("li").first().locator("span").first()).not.toHaveText(first!);
  await list.getByRole("button", { name: /Save as NPC/ }).first().click();
  await expect(list.getByText("Saved")).toBeVisible();
  await page.getByRole("radio", { name: "Places" }).click();
  await expect(list.getByRole("button", { name: /Save as place/ }).first()).toBeVisible();
  await expect(page.getByText("Ebb kel marra")).toBeVisible();
});

test("pantheon: domains filter and relations both ways", async ({ page }) => {
  await page.goto("/dev/m6/pantheon");
  await expect(page.getByRole("link", { name: /Maren of the Deep/ })).toBeVisible();
  await expect(page.getByLabel("Relations").first()).toContainText("Sol Invictar");
  await page.getByRole("navigation", { name: "Domains" }).getByRole("link", { name: /light/i }).click();
  await expect(page).toHaveURL(/domain=light/);
  await expect(page.getByRole("link", { name: /Maren of the Deep/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Sol Invictar/ }).first()).toBeVisible();
});

test("economy: shop prices with markup, treasure roll logs to loot", async ({ page }) => {
  await page.goto("/dev/m6/economy");
  // Potion of Healing 50 gp at 110% = 55 gp.
  await expect(page.getByRole("row", { name: /Potion of Healing/ })).toContainText("55 gp");
  await page.getByLabel("Convert").fill("1 crown");
  await expect(page.getByText(/500\s+cp/)).toBeVisible();
  await page.getByRole("button", { name: "Roll 1d100" }).click();
  await expect(page.getByText(/1d100 → \d+/)).toBeVisible();
  await page.getByRole("button", { name: "Add to loot log" }).click();
  await expect(page.getByText("Logged to the loot log.")).toBeVisible();
  await expect(page.getByText("Coin purse from the mill")).toBeVisible();
});

test("cosmos, rules, sound and systems render", async ({ page }) => {
  await page.goto("/dev/m6/cosmos");
  await expect(page.getByRole("img", { name: /6 planes, 5 connections/ })).toBeVisible();
  await page.goto("/dev/m6/rules");
  await expect(page.getByText("On the Run screen").first()).toBeVisible();
  await expect(page.getByText("D&D 5e (2024)")).toBeVisible();
  await page.goto("/dev/m6/sound");
  await page.getByRole("button", { name: /^tavern/i }).click();
  await expect(page.getByText("Now playing")).toBeVisible();
  await expect(page.locator("iframe[src*='youtube-nocookie.com/embed/']")).toHaveCount(1);
  await page.getByLabel(/Scene check/).fill("Ambush at the bridge");
  await expect(page.getByText("Mood:")).toContainText("combat");
  await page.goto("/dev/m6/systems");
  await page.getByRole("radio", { name: /Rules-light/ }).click();
  await expect(page.getByRole("heading", { name: "Bog Hag" })).toBeVisible();
  await expect(page.getByText(/^(Easy|Fair|Hard|Deadly)$/)).toBeVisible();
});

test("calendar: today, moons, holidays and month paging", async ({ page }) => {
  await page.goto("/dev/m6/calendar");
  await expect(page.getByText(/^\w+, 12 Harvest 1203$/)).toBeVisible();
  await expect(page.getByText(/Tide Feast/).first()).toBeVisible();
  await expect(page.getByText(/in 6 days/)).toBeVisible();
  await expect(page.locator("td[aria-current=date]")).toContainText("12");
  await page.getByRole("link", { name: "Next month" }).click();
  await expect(page.getByRole("heading", { name: "Leaffall 1203" })).toBeVisible();
  await page.getByRole("button", { name: "+1 week" }).click();
  await expect(page.getByRole("status")).toContainText("Preview");
});

test("timeline: eras, zoom and one entity's events", async ({ page }) => {
  await page.goto("/dev/m6/timeline?zoom=century");
  await expect(page.getByText("Age of Salt")).toBeVisible();
  await expect(page.getByText("▸ Session 4: Smoke over the marsh")).toBeVisible();
  await expect(page.getByText("Dates the calendar couldn’t read (1)")).toBeVisible();
  await page.goto("/dev/m6/timeline?about=00000000-0000-4000-8000-000000000020");
  await expect(page.getByRole("link", { name: /Founding of Duskport/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Saltmarsh Mill burns/ })).toHaveCount(0);
});

test("world health: thin entries for next session and contradictions", async ({ page }) => {
  await page.goto("/dev/m6/health");
  const soon = page.locator("section").filter({ has: page.getByRole("heading", { name: "Needed next session" }) });
  await expect(soon.getByRole("link", { name: /Captain Marrow/ })).toBeVisible();
  await expect(soon.getByRole("link", { name: /Dock guard/ })).toBeVisible();
  await expect(soon.getByText(/What does this NPC want/).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Two ages for Brann Kettle/ })).toBeVisible();
});

test("print: tents, initiative and cards; toolbar hidden on paper", async ({ page }) => {
  await page.goto("/dev/m6/print");
  await expect(page.getByRole("article", { name: "Ysolde Varn tent" })).toBeVisible();
  // A linked portrait replaces the initials (T-09.05.02).
  await expect(page.getByRole("article", { name: "Ysolde Varn tent" }).locator("img")).toHaveCount(1);
  await expect(page.getByRole("article", { name: "Brann Kettle tent" }).locator("img")).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Ysolde Varn" }).uncheck();
  await expect(page.getByRole("article", { name: "Ysolde Varn tent" })).toHaveCount(0);
  await page.goto("/dev/m6/print?kind=initiative");
  await expect(page.getByRole("article", { name: "Mira tent" })).toContainText("AC 13");
  await page.goto("/dev/m6/print?kind=spells");
  await expect(page.getByRole("article", { name: "Shield card" })).toContainText("1st-level abjuration");
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
  await expect(page.getByRole("article", { name: "Tidecall card" })).toBeVisible();
});

test("random tables: nested roll, scoped names, history, save and paste", async ({ page }) => {
  await page.goto("/dev/m6/tables");
  // The page title now comes from the shell's Workshop title block (first-time review, choice 4 A), which dev previews skip.
  await expect(page.getByRole("button", { name: /^Taverns/ })).toBeVisible();
  await page.getByRole("button", { name: /^Taverns/ }).click();
  await expect(page.getByTestId("roll-result")).toHaveText(/\S/);
  await expect(page.getByTestId("roll-result")).not.toContainText("{{");
  // Scoped "Names" uses Saltborn names in that culture.
  await page.getByLabel("Rolling in").selectOption({ label: "Saltborn" });
  await page.getByRole("button", { name: /^Names/ }).click();
  await expect(page.getByTestId("roll-result")).toHaveText(/^(Ysolde|Brann|Maren|Tobin|Isolt|Corwen|Wenna) (Varn|Kettle|Marrow|Saltry|Trask)$/);
  await page.getByRole("button", { name: /Show the 3 parts/ }).click();
  await expect(page.getByText(/Saltborn given/).first()).toBeVisible();
  await page.getByRole("button", { name: "NPC", exact: true }).first().click();
  await expect(page.getByText(/Saved as npc/)).toBeVisible();
  // The roll on screen isn't repeated in the history (note #431): only the Taverns roll is listed.
  const history = page.getByRole("list", { name: "Earlier rolls" });
  await expect(history.locator("li")).toHaveCount(1);
  await expect(history).toContainText("Taverns");
  // Paste a list to make a table, then roll it.
  await page.getByLabel("Table name").fill("Bait shop stock");
  await page.getByLabel("Entries").fill("1. Worms\n2. Worms\n3. Glowing worms");
  await expect(page.getByText("2 entries", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Create table" }).click();
  await page.getByRole("button", { name: /^Bait shop stock/ }).click();
  await expect(page.getByTestId("roll-result")).toHaveText(/Worms|Glowing worms/);
});

test("travel: plan a journey with weather and checks, log downtime, prompt a world turn", async ({ page }) => {
  await page.goto("/dev/m6/travel");
  await page.getByRole("combobox", { name: "Journey" }).selectOption({ label: "Duskport to Saltmarsh Mill (planned)" });
  // 40 miles on foot through rough ground = 12 mi a day = 4 days.
  await expect(page.getByTestId("journey-days")).toHaveText("4 days");
  await page.getByRole("button", { name: "Roll the trip" }).click();
  const trip = page.getByRole("region", { name: "Trip" });
  await expect(trip.locator("ol > li")).toHaveCount(4);
  // The Saltborn region's own Weather table is used, and days carry calendar dates.
  await expect(trip.locator("ol > li").first()).toContainText(/Sea fog until noon|Salt wind and spray|Squall from the west|Clear and cold/);
  await expect(trip.locator("ol > li").first()).toContainText(/Harvest|\d{4}/);
  await page.getByRole("button", { name: "Save to this journey" }).click();
  await expect(page.getByText("Saved (preview).")).toBeVisible();
  await page.getByRole("button", { name: "Arrive: move the calendar 4 days" }).click();
  await expect(page.getByRole("link", { name: "Run a world turn" })).toBeVisible();

  // Downtime
  await page.getByRole("combobox", { name: "Character" }).selectOption({ label: "Rook" });
  await page.getByRole("combobox", { name: "Activity" }).selectOption({ label: "Training" });
  await page.getByLabel("Days", { exact: true }).fill("10");
  await page.getByRole("button", { name: /Roll d20/ }).click();
  await expect(page.getByTestId("downtime-result")).toContainText(/Setback|Some progress|Solid result|Great result/);
  await page.getByRole("button", { name: "Log downtime" }).click();
  const board = page.getByRole("list", { name: "Downtime by character" });
  await expect(board).toContainText("Rook");
  await expect(board).toContainText("10 days in all");
  await expect(board).toContainText("Mira");
  await expect(page.getByRole("button", { name: "Downtime over: move the calendar 10 days" })).toBeVisible();
});

test("export: one click downloads a zip of Markdown and JSON", async ({ page }) => {
  await page.goto("/dev/m6/export");
  await expect(page.getByRole("button", { name: "Download everything (.zip)" })).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download everything (.zip)" }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^The-Shattered-Coast-\d{4}-\d{2}-\d{2}\.zip$/);
  const fs = await import("node:fs/promises");
  const { readZip } = await import("../../src/features/export/zip");
  const files = readZip(new Uint8Array(await fs.readFile((await dl.path())!)));
  const names = files.map((f) => f.path);
  expect(names.some((n) => /\/lore\/culture\/saltborn\.md$/.test(n))).toBe(true);
  expect(names.some((n) => n.endsWith("/world.json"))).toBe(true);
  expect(names.some((n) => n.endsWith("/README.md"))).toBe(true);
  await expect(page.getByText(/Downloaded \d+ entries in \d+ files/)).toBeVisible();
});

test("party stats: paste fills the form, then save", async ({ page }) => {
  await page.goto("/dev/m6/systems");
  await page.getByText("Paste stats instead").click();
  await page.getByLabel("One character per line").fill("Rook: AC 18, HP 31, Init +1, PP 13, Speed 30, Saves Str +5 Con +4\nNobody: AC 9");
  await page.getByRole("button", { name: "Fill the form" }).click();
  await expect(page.getByText(/Filled 1 character\. No PC named Nobody/)).toBeVisible();
  await expect(page.getByLabel("AC for Rook")).toHaveValue("18");
  // Six save boxes, not one "Saves" box (parked follow-up from PR 481).
  await expect(page.getByLabel("Strength save for Rook")).toHaveValue("+5");
  await expect(page.getByLabel("Constitution save for Rook")).toHaveValue("+4");
  await expect(page.getByLabel("Dexterity save for Rook")).toHaveValue("");
  await page.getByLabel("Save notes for Rook").fill("Advantage on saves against poison, and against being frightened while raging");
  await page.getByLabel("Max HP for Tamsin").fill("24");
  // Card #534: Mira's player keeps a sheet, so her numbers come from it and can't be typed.
  const mira = page.getByRole("region", { name: "Mira: from the player's sheet" });
  await expect(mira).toContainText("From the player's sheet");
  await expect(mira.getByLabel("AC for Mira")).toHaveText("13");
  await expect(page.getByRole("textbox", { name: "Max HP for Mira" })).toHaveCount(0);
  await page.getByRole("button", { name: "Save party stats" }).click();
  await expect(page.getByText("Saved (preview).")).toBeVisible();
});

test("history: changes since a version, restore, this week and the trash", async ({ page }) => {
  await page.goto("/dev/m6/history/versions");
  const changes = page.getByRole("region", { name: "Changes since this version" });
  await expect(changes).toContainText("Summary");
  await expect(changes).toContainText("Added: Paid Captain Marrow for something.");
  await page.getByRole("list", { name: "Versions" }).getByRole("button").nth(1).click();
  await expect(changes).toContainText("DM notes");
  await expect(changes).toContainText("Was: Ysolde");
  await changes.getByRole("button", { name: "Restore this version" }).click();
  await expect(changes.getByRole("status")).toContainText("Restored the version");

  await page.goto("/dev/m6/history");
  await expect(page.getByRole("region", { name: "This week" })).toContainText("Saltmarsh Mill");
  await expect(page.getByRole("region", { name: "This week" })).toContainText("Deleted");
  const trash = page.getByRole("list", { name: "Deleted entries" });
  await trash.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("The trash is empty.")).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Captain Marrow's first mate");
});
