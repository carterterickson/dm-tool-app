import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * Carter's returned cards #511 (random tables), #503 (Mysteries Edit) and #500 (Character Arcs),
 * Dec 10. Against the local app with the Anthropic stand-in (canned options, not real model
 * output): see ai-help.spec.ts for how to start both. SHOTS=<folder> saves light and dark shots.
 */
test.skip(!process.env.AI_STANDIN, "needs the Anthropic stand-in (AI_STANDIN=1)");
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const standin = "http://127.0.0.1:54420";
const calls = async (page: Page) => ((await (await page.request.get(`${standin}/_log`)).json()).log as unknown[]).length;

async function shot(page: Page, name: string, target?: Locator) {
  const dir = process.env.SHOTS;
  if (!dir) return;
  const project = test.info().project.name;
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const path = `${dir}/${name}-${project}-${scheme}.png`;
    if (target) await target.screenshot({ path });
    else await page.screenshot({ path });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test.beforeAll(async ({ browser }) => {
  // A fresh sample world each run, so saved AI options start empty.
  const page = await browser.newPage();
  await page.goto("/worlds");
  const reset = page.getByRole("button", { name: /(Load|Reset) sample world/ });
  await expect(reset).toBeVisible();
  page.on("dialog", (d) => d.accept());
  await reset.click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}/, { timeout: 60_000 });
  await page.close();
});

test("#511 random tables: no hint lines, no repeats this session", async ({ page }) => {
  await page.goto("/sample/w/build/tables");
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("dmtool:")).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await expect(page.getByText(/Weights: 3x/)).toHaveCount(0);
  const quirks = page.getByRole("button", { name: /^Quirks/ }).first();
  const seen: string[] = [];
  for (let i = 0; i < 25; i++) {
    await quirks.click();
    const text = (await page.getByTestId("roll-result").textContent())!.trim();
    await expect.poll(async () => (await page.getByTestId("roll-result").textContent())!.trim()).toBe(text);
    seen.push(text);
  }
  expect(new Set(seen).size).toBe(25);
  await expect(page.getByText(/Scroll the box/)).toHaveCount(0);
  await expect(page.getByTestId("session-picks")).toContainText("25 drawn this session");
  // Steps show no dice.
  await page.getByRole("button", { name: /^Names/ }).first().click();
  await page.getByRole("button", { name: /Show the \d parts/ }).click();
  await expect(page.locator("ol")).not.toContainText("→");
  await shot(page, "511-tables");
  await page.getByRole("button", { name: "Start fresh" }).click();
  await expect(page.getByTestId("session-picks")).toHaveCount(0);
});

test("#503 Mysteries: a clear Edit after adding, and on every clue and conclusion", async ({ page }) => {
  await page.goto("/sample/c/story/mysteries");
  await page.getByRole("button", { name: "Suggest conclusions with AI" }).click();
  const list = page.getByRole("group", { name: "AI suggestions" }).first();
  await list.getByRole("button", { name: "Edit" }).first().click();
  await page.getByLabel("Edit the suggestion").fill("Corva Fenmoor hid the lamp oil — why it matters: she will bargain");
  await page.getByRole("button", { name: "Add conclusion" }).click();
  const edit = page.getByRole("link", { name: /^Edit Corva Fenmoor hid the lamp oil/ }).first();
  await expect(edit).toBeVisible();
  await expect(edit).toContainText("Edit it");
  const box = await edit.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(34);
  await shot(page, "503-added", page.getByRole("status").filter({ hasText: "Added" }));
  // Every clue row has its own Edit link.
  const clue = page.getByRole("link", { name: "Edit Ship's bells in the manor cellar" });
  await expect(clue).toBeVisible();
  await clue.click();
  await expect(page).toHaveURL(/\/lore\/[0-9a-f-]{36}\/edit\?back=/);
  // Review #542: Save goes back to Mysteries, not the wiki.
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/story\/mysteries$/);
  await expect(page.getByRole("heading", { name: /^Conclusions/ })).toBeVisible();
});

test("#548 Treasure opens options first; a dragon's hoard is a fortune; Weather has a long list", async ({ page }) => {
  await page.goto("/sample/w/build/tables");
  await expect(page.getByRole("button", { name: /^Weather\s*4\d entries/ })).toBeVisible();
  await page.getByRole("button", { name: /^Treasure\s*Set options/ }).click();
  const box = page.getByTestId("treasure-box");
  await expect(box).toBeVisible();
  await expect(page.getByTestId("treasure-result")).toHaveCount(0);
  await shot(page, "548-options", box);
  await box.getByLabel("Found on or in").selectOption("A dragon's lair");
  await box.getByLabel("How much").selectOption("hoard");
  await box.getByLabel("How tough the foe or place").selectOption("17+");
  await box.getByRole("button", { name: "Draw treasure" }).click();
  const result = page.getByTestId("treasure-result");
  await expect(result).toContainText(/Magic item/);
  await expect(result).toContainText(/\((very rare|legendary|rare)\)/);
  const total = Number((await result.getByText(/^About [\d,]+ gp/).innerText()).replace(/[^\d]/g, ""));
  expect(total).toBeGreaterThan(50000);
  await shot(page, "548-dragon-hoard", page.locator("section[aria-live]"));
  // Options stay; untick everything but magic.
  await page.getByRole("button", { name: "Change options" }).click();
  for (const k of ["Coins", "Gems", "Art objects", "Odds and ends"]) await box.getByLabel(k).uncheck();
  await box.getByRole("button", { name: "Draw treasure" }).click();
  await expect(result.locator("li")).not.toHaveCount(0);
  for (const li of await result.locator("li").all()) await expect(li).toContainText("Magic item");
});

test("#500 arcs: options stay, switch, edit, come back saved; Edit arc under every name; row lines up", async ({ page }) => {
  await page.goto("/sample/c/story/characters");
  const sheet = page.getByRole("table", { name: "Character arcs sheet" });
  for (const pc of ["Brannoc Ashby", "Seraphine Vold", "Tamsin Reed", "Wren Talloway"]) await expect(sheet.getByRole("link", { name: `Edit ${pc}'s arc` })).toBeVisible();

  const row = sheet.getByRole("row", { name: "Seraphine Vold" });
  // The hint and its button share a line.
  const hint = row.getByText("Has a struggle. Build an obstacle in the world to push on it.");
  const ask = row.getByRole("button", { name: "Get a question" });
  const [h, a] = [await hint.boundingBox(), await ask.boundingBox()];
  // Laptop: on one line, centred. Phone: the button wraps under the hint, flush left.
  if (test.info().project.name === "laptop") expect(Math.abs(h!.y + h!.height / 2 - (a!.y + a!.height / 2))).toBeLessThan(4);
  else expect(Math.abs(h!.x - a!.x)).toBeLessThan(4);
  await ask.click();
  await expect(row.getByRole("status", { name: /Leading question for Seraphine/ })).toContainText("Ask Alex:");
  await expect(row.getByRole("status", { name: /Leading question/ })).not.toContainText("d20");
  await shot(page, "500-question-row", row);

  await row.getByRole("button", { name: "Suggest an obstacle for Seraphine Vold with AI" }).click();
  const tray = page.getByRole("group", { name: "AI suggestions: obstacles for Seraphine Vold" });
  const first = tray.getByRole("button", { name: /Captain Orrin Galt holds the only chart/ });
  await expect(first).toBeVisible();
  // Click the option's start: its "Read all" sits at the end of the line.
  const at = { position: { x: 8, y: 8 } };
  await first.click(at);
  await expect(row).toContainText("Captain Orrin Galt holds the only chart");
  await expect(tray.getByRole("button", { name: /Tide Guild has sworn/ })).toBeVisible();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  // Switch to another.
  await tray.getByRole("button", { name: /Lord Aldric Fenmoor bought/ }).click(at);
  await expect(row).toContainText("Lord Aldric Fenmoor bought the wreck rights");
  // Edit one and use it.
  await tray.getByRole("button", { name: "Edit" }).nth(1).click();
  await page.getByLabel("Edit the suggestion").fill("The Tide Guild's divers guard the chapel until Lamp Night");
  await page.getByRole("button", { name: "Use this" }).click();
  await expect(row).toContainText("The Tide Guild's divers guard the chapel");
  await expect(tray.getByRole("button", { name: /The Tide Guild's divers guard the chapel/ })).toHaveAttribute("aria-pressed", "true");
  await tray.scrollIntoViewIfNeeded();
  await shot(page, "500-tray", page.getByRole("row", { name: "Seraphine Vold" }));

  // Three more: new ones on top, the first three still there.
  await tray.getByRole("button", { name: "Three more" }).click();
  await expect(tray.getByRole("button", { name: /Sister Ilse keeps/ })).toBeVisible();
  await expect(tray.getByRole("button", { name: /Captain Orrin Galt holds/ })).toBeVisible();

  // Later: the same ask shows the saved options without asking the AI.
  await page.reload();
  const before = await calls(page);
  const again = page.getByRole("row", { name: "Seraphine Vold" });
  await again.getByRole("button", { name: /AI options for Seraphine Vold's obstacle/ }).click();
  const tray2 = page.getByRole("group", { name: "AI suggestions: obstacles for Seraphine Vold" });
  await expect(tray2.getByText(/Saved from before \(\d+\)/)).toBeVisible();
  await expect(tray2.getByRole("button", { name: /The Tide Guild's divers guard the chapel/ })).toHaveAttribute("aria-pressed", "true");
  expect(await calls(page)).toBe(before);
  await shot(page, "500-saved", again);
  await page.emulateMedia({ colorScheme: "light" });
});
