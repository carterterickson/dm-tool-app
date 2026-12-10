import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * Carter's notes on AI help (cards #428-#432, Dec 9). Against the local app with the Anthropic
 * stand-in (canned options, not real model output): start it first, then the app with
 * ANTHROPIC_API_KEY=sk-ant-standin-… ANTHROPIC_BASE_URL=http://127.0.0.1:54420 AI_ENABLED=on.
 * SHOTS=<folder> also saves light and dark screenshots of each result.
 */
test.skip(!process.env.AI_STANDIN, "needs the Anthropic stand-in (AI_STANDIN=1)");
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const standin = "http://127.0.0.1:54420";
type Logged = { system: string; prompt: string };
const lastCall = async (page: Page) => ((await (await page.request.get(`${standin}/_log`)).json()).log as Logged[]).at(-1)!;

async function sample(page: Page) {
  await page.goto("/worlds");
  await expect(page.getByRole("button", { name: /(Load|Reset) sample world/ })).toBeVisible();
  if (await page.getByRole("button", { name: "Load sample world" }).isVisible()) {
    await page.getByRole("button", { name: "Load sample world" }).click();
    await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}/);
  }
}

async function shot(page: Page, name: string, target?: Locator) {
  const dir = process.env.SHOTS;
  if (!dir) return;
  const project = test.info().project.name;
  // Fixed bars would be stitched over an element screenshot.
  if (target) await page.addStyleTag({ content: "header, nav, [class*='sticky'], [class*='fixed'] { visibility: hidden !important; }" });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const path = `${dir}/${name}-${project}-${scheme}.png`;
    if (target) await target.screenshot({ path });
    else await page.screenshot({ path });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await sample(page);
  await page.close();
});

test("#428 rumors show True / Partly / False before Read all", async ({ page }) => {
  await page.goto("/sample/c/world/trackers");
  await page.getByRole("button", { name: /Suggest rumors.*with AI/ }).click();
  const list = page.getByRole("group", { name: "AI suggestions" });
  await expect(list.getByText("Partly", { exact: true })).toBeVisible();
  await expect(list.getByText("True", { exact: true })).toBeVisible();
  await expect(list.getByText("False", { exact: true })).toBeVisible();
  await expect(list).not.toContainText("| partly");
  await list.getByText("False", { exact: true }).scrollIntoViewIfNeeded();
  await shot(page, "428-rumors", list);
});

test("#429 the encounter AI reads in fight order", async ({ page }) => {
  await page.goto("/sample/c/encounters");
  await page.getByRole("link", { name: /Ghouls in the nave/ }).first().click();
  await page.getByRole("button", { name: "Make it interesting with AI" }).click();
  const flow = page.getByRole("list", { name: "How the fight runs" });
  await expect(flow).toBeVisible();
  await expect(flow).toContainText("Round 1");
  await expect(flow).toContainText("Round 2 · Twist");
  await expect(flow).toContainText("Other way to win");
  // Read-aloud text for the players, with nothing hidden in it (Carter's pick note).
  await expect(flow.getByText("Read aloud")).toHaveCount(4);
  await expect(flow).toContainText("Cold black water swallows your boots");
  // Tapping a step marks it as where the fight is now.
  const twist = flow.getByRole("button", { name: /Twist: mark as where the fight is now/ });
  await twist.click();
  await expect(twist).toHaveAttribute("aria-pressed", "true");
  await shot(page, "429-encounter", page.getByRole("region", { name: "Make it interesting" }));
});

test("#430 each handout rewrite says what it's about", async ({ page }) => {
  await page.goto("/sample/w/handouts");
  await page.getByRole("button", { name: /An invitation from Fenmoor/ }).first().click();
  await page.getByRole("button", { name: "Rewrite it with AI" }).click();
  const list = page.getByRole("group", { name: "AI suggestions" });
  await expect(list.getByText("Fenmoor invites them to dinner and asks them to come unarmed")).toBeVisible();
  await expect(list.getByText("Corva, not Aldric, writes secretly: meet her at the lighthouse")).toBeVisible();
  await shot(page, "430-handouts", list);
  await list.getByText("Fenmoor offers a reward").click();
  const body = page.getByLabel(/^Text/);
  await expect(body).toHaveValue(/^To the brave friends of Brinehold,/);
  await expect(body).not.toHaveValue(/---/);
});

test("#431 roll history shows 3 earlier rolls and scrolls; table AI asks for the thing itself", async ({ page }) => {
  await page.goto("/sample/w/build/tables");
  const clear = page.getByRole("button", { name: "Clear", exact: true });
  if (await clear.isVisible()) await clear.click();
  const names = page.getByRole("button", { name: /^Names/ }).first();
  for (let i = 0; i < 6; i++) await names.click();
  const earlier = page.getByRole("list", { name: "Earlier rolls" });
  await expect(earlier.getByRole("listitem")).toHaveCount(5);
  await expect.poll(() => earlier.evaluate((el) => el.scrollHeight > el.clientHeight + 20)).toBe(true);
  const shown = await earlier.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return [...el.children].filter((c) => c.getBoundingClientRect().bottom <= box.bottom + 2).length;
  });
  expect(shown).toBe(3);
  // Review #511: no "N more. Scroll the box" line under it.
  await expect(page.getByText(/Scroll the box/)).toHaveCount(0);
  await earlier.scrollIntoViewIfNeeded();
  await shot(page, "431-history");

  await page.getByLabel("Table name").fill("Market Stalls");
  await page.getByRole("button", { name: "Fill the table with AI" }).click();
  const list = page.getByRole("group", { name: "AI suggestions" });
  await expect(list).toContainText("The Salted Hook: smoked eel and harbor gossip");
  await expect(list).toContainText("(and 9 more)");
  expect(JSON.stringify((await lastCall(page)).prompt)).toContain("each entry IS one of them");
  await list.scrollIntoViewIfNeeded();
  await shot(page, "431-table-ai", list);
});

test("#432 relationship AI fills Kind, Attitude, Since and plain sides", async ({ page }) => {
  await page.goto("/sample/w/lore/graph");
  await page.getByText("Add a relationship").click();
  const form = page.locator("details", { hasText: "Add a relationship" });
  await form.getByLabel("From", { exact: true }).selectOption({ label: "Lady Corva Fenmoor" });
  await form.getByLabel("To", { exact: true }).selectOption({ label: "Lord Aldric Fenmoor" });
  await form.getByRole("button", { name: "Suggest how they know each other" }).click();
  const list = form.getByRole("group", { name: "AI suggestions" });
  await expect(list.getByText("since 2 Seedtide 1189")).toBeVisible();
  const call = await lastCall(page);
  expect(call.system).toContain("Pick the one that fits.");
  expect(call.system).toMatch(/written like "\d+ \w+ \d+"/);
  await list.scrollIntoViewIfNeeded();
  await shot(page, "432-relationship", list);
  await list.getByRole("button", { name: "Use this" }).nth(1).click();
  await expect(form.getByLabel("Kind")).toHaveValue("debt");
  await expect(form.getByLabel("Attitude")).toHaveValue("-1");
  await expect(form.getByLabel("Since")).toHaveValue("Emberfall 1201");
  await expect(form.getByLabel("From’s side reads")).toHaveValue("owes him 2,000 gold for her sister's ransom");

  // A Kind the DM chose is kept.
  await form.getByLabel("Kind").selectOption("family");
  await list.getByRole("button", { name: "Three more" }).click();
  await expect(list.getByRole("button", { name: "Use this" }).first()).toBeVisible();
  expect((await lastCall(page)).system).toContain('The DM chose "Family"');
  // Using an option keeps the Kind the DM chose (Codex on #497).
  await list.getByRole("button", { name: "Use this" }).nth(1).click();
  await expect(form.getByLabel("Kind")).toHaveValue("family");
  await expect(form.getByLabel("Since")).toHaveValue("Emberfall 1201");
});
