import { expect, test } from "@playwright/test";

/**
 * Carter's card #580 (Dec 10): AI on Secrets and clues, weighted by importance, plus single clues.
 * Against the local app with the Anthropic stand-in (canned options, not real model output): see
 * ai-help.spec.ts for how to start both.
 */
test.skip(!process.env.AI_STANDIN, "needs the Anthropic stand-in (AI_STANDIN=1)");
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const standin = "http://127.0.0.1:54420";
type Logged = { system: string; prompt: string };
const lastCall = async (page: import("@playwright/test").Page) => ((await (await page.request.get(`${standin}/_log`)).json()).log as Logged[]).at(-1)!;

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto("/worlds");
  const reset = page.getByRole("button", { name: /(Load|Reset) sample world/ });
  await expect(reset).toBeVisible();
  page.on("dialog", (d) => d.accept());
  await reset.click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}/, { timeout: 60_000 });
  await page.close();
});

const detail = (page: import("@playwright/test").Page) => page.getByRole("region", { name: "Picked thread or secret" });
const openSecret = async (page: import("@playwright/test").Page, name: string) => {
  await page.goto("/sample/c/story");
  await page.getByRole("navigation", { name: "Threads and secrets" }).getByRole("link", { name: new RegExp(name) }).click();
  await expect(detail(page).getByRole("heading", { name: new RegExp(name) })).toBeVisible();
};

test("#580 suggest a Key secret and add it with its 3 clues", async ({ page }) => {
  await page.goto("/sample/c/story?pick=new-secret");
  const box = page.getByTestId("secret-ai");
  await expect(box.getByRole("combobox")).toHaveValue("3");
  await box.getByRole("button", { name: "Suggest secrets with AI" }).click();
  const opt = box.getByRole("button", { name: /Orrin sank the Gannet himself/ }).first();
  await expect(opt).toBeVisible();
  // The ask names the level and how many clue lines to write.
  const call = await lastCall(page);
  expect(call.prompt).toContain("Key: it changes the whole campaign");
  expect(call.prompt.match(/^Clue: /gm)?.length).toBeGreaterThanOrEqual(3);
  await expect(box.getByText("Key · 3 clues").first()).toBeVisible();
  await opt.click();
  await expect(box.getByRole("status")).toContainText("with 3 clues");
  await expect(box.getByRole("link", { name: /Edit Orrin sank the Gannet himself/ })).toBeVisible();
  await openSecret(page, "Orrin sank the Gannet himself");
  const d = detail(page);
  await expect(d).toContainText("0 of 3 clues found");
  await expect(d).toContainText("3 clues ✓");
  await expect(d).toContainText("The Gannet's logbook in Orrin's sea chest");
  await expect(d.getByLabel("importance 3")).toBeVisible();
  // Ticking a clue marks it found and saves at once.
  await d.getByLabel("Found: The Gannet's logbook in Orrin's sea chest").check();
  await expect(d).toContainText("1 of 3 clues found");
});

test("#580 a Useful secret with one clue asks for the missing one", async ({ page }) => {
  await openSecret(page, "The Lamp-Mother is bribed");
  const d = detail(page);
  await expect(d).toContainText("needs 1 more clue");
  await d.getByRole("button", { name: "Suggest clues with AI (needs 1 more)" }).click();
  await expect(d.getByRole("button", { name: /Wet green thread/ }).first()).toBeVisible();
  const call = await lastCall(page);
  expect(call.prompt).toContain("Useful secret");
  expect(call.prompt).toContain("Oil receipts signed by the Lamp-Mother");
  await d.getByRole("button", { name: /Wet green thread/ }).first().click();
  await expect(d.getByRole("status")).toContainText("Added");
  await page.reload();
  await expect(detail(page)).toContainText("2 clues ✓");
});

test("#568 Story arcs: suggest a next beat and move the party to it", async ({ page }) => {
  await page.goto("/sample/c/story/arcs");
  const arc = page.getByRole("article", { name: "The dark lighthouse" });
  await expect(arc.getByText("Party here")).toBeVisible();
  await arc.getByRole("button", { name: "Suggest a next beat" }).click();
  const opt = arc.getByRole("button", { name: /Corva Fenmoor offers the party a bargain/ }).first();
  await expect(opt).toBeVisible();
  await opt.click();
  await expect(arc.getByRole("status")).toContainText("Added");
  await page.reload();
  const beats = page.getByRole("list", { name: "Beats in The dark lighthouse" });
  await expect(beats.getByRole("listitem")).toHaveCount(4);
  await expect(beats.getByRole("listitem").last()).toContainText("When: When they next visit the manor");
  await beats.getByRole("button", { name: "Move the party here: Lamp Night" }).click();
  await expect(beats.getByRole("listitem").filter({ hasText: "Lamp Night" })).toContainText("Party here");
  await expect(page.getByRole("article", { name: "The dark lighthouse" })).toContainText("2 of 4 done");
});

test("#568 Mysteries: tick a clue found and the meter moves", async ({ page }) => {
  await page.goto("/sample/c/story/mysteries");
  const card = page.getByRole("article", { name: "The governor is behind the wrecks" });
  await expect(card).toContainText("3 reachable · 1 found");
  await card.getByLabel("Found: Ship's bells in the manor cellar").check();
  await expect(card).toContainText("3 reachable · 2 found");
  await page.locator("summary", { hasText: "Clue map" }).click();
  await expect(page.getByRole("img", { name: /Clue map/ })).toBeVisible();
});

test("#568 Character arcs: several arcs per PC, add another, see them all on Run", async ({ page }) => {
  await page.goto("/sample/c/story/characters");
  await page.getByRole("navigation", { name: "Player characters" }).getByRole("link", { name: /Tamsin/ }).click();
  await expect(page).toHaveURL(/\?pc=/);
  const tamsin = page.getByRole("article", { name: "Tamsin Reed" });
  const arcs = tamsin.getByRole("list", { name: "Tamsin Reed arcs" });
  await expect(arcs.locator(":scope > li")).toHaveCount(1);
  await tamsin.getByPlaceholder(/e\.g\. Tamsin/).fill("Tamsin and the Keepers");
  await tamsin.getByRole("button", { name: "Add" }).first().click();
  await expect(arcs.locator(":scope > li")).toHaveCount(2);
  await expect(arcs.getByRole("link", { name: "Edit arc 2 of Tamsin Reed" })).toBeVisible();

  await page.goto("/sample/s/4/run");
  await page.getByRole("button", { name: /^(◎ )?Arcs$/ }).first().click();
  const glance = page.getByRole("region", { name: "Character arcs at a glance" });
  await expect(glance.getByRole("article")).toHaveCount(4);
  await expect(glance.getByRole("article", { name: "Brannoc Ashby arcs" })).toContainText("Will Brannoc forgive the crew that left his father to drown?");
  await expect(glance.getByRole("article", { name: "Wren Talloway arcs" })).toContainText("Will Wren take over Orrin's crew?");
});
