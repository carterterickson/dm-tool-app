import { expect, test } from "@playwright/test";

// M2 screens on sample data (no database): the real components with in-memory actions.

test("debrief: proposals from the log, skip, edit, keep improvised, seed, finish", async ({ page }) => {
  await page.goto("/dev/m2/debrief");
  const who = page.getByRole("region", { name: "Who and what showed up" });
  await expect(who.getByRole("link", { name: "Captain Marrow is alive and hiding in the marsh" })).toBeVisible();
  await expect(page.getByLabel("Role of Captain Marrow is alive and hiding in the marsh")).toHaveValue("revealed");
  await expect(page.getByLabel("Role of Goblin Warrior", { exact: false }).first()).toHaveCount(0);
  await expect(page.getByLabel("Role of Old Pell")).toHaveValue("met");
  await expect(page.getByLabel("Role of Duskport")).toHaveValue("visited");
  // PCs never become appearances.
  await expect(who.getByRole("link", { name: "Rook" })).toHaveCount(0);

  const total = await who.getByRole("listitem").count();
  await expect(who.getByText(`${total} of ${total} will be added`)).toBeVisible();
  await page.getByLabel("Note for Brann Kettle").fill("Carried out of the fire by Rook");
  await page.getByRole("listitem").filter({ has: page.getByLabel("Role of Duskport") }).getByRole("button", { name: "Skip" }).click();
  await expect(who.getByText(`${total - 1} of ${total} will be added`)).toBeVisible();

  const improv = page.getByRole("region", { name: "Made up at the table" });
  await expect(improv.getByRole("link", { name: "Old Pell" })).toBeVisible();
  await page.getByRole("group", { name: "Keep or discard Gull's Rest" }).getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("group", { name: "Keep or discard Gull's Rest" }).getByRole("button", { name: "Discard" })).toHaveAttribute("aria-pressed", "true");

  await page.getByLabel("New idea for next time").fill("The guild sends a collector");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("The guild sends a collector")).toBeVisible();
  await expect(page.getByText("All changes saved")).toBeVisible();

  await page.getByRole("button", { name: "Finish and write recap" }).click();
  await expect(page).toHaveURL(/\/dev\/m2\/recap$/);
});

test("recap: guide, read-aloud version and copy", async ({ page, context, isMobile }) => {
  if (!isMobile) await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/dev/m2/recap");
  await expect(page.getByText(/sentences · aim for about 5/)).toBeVisible();
  await expect(page.getByText(/^Previously, on Salt and Ash… The party began in Duskport/)).toBeVisible();
  await page.getByLabel("Recap").fill("**Where we were.** Nowhere at all.");
  await expect(page.getByText("1 sentence · aim for about 5")).toBeVisible();
  await expect(page.getByText("Previously, on Salt and Ash… Nowhere at all.")).toBeVisible();
  if (!isMobile) {
    await page.getByRole("button", { name: "Copy for group chat" }).click();
    await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Where we were. Nowhere at all.");
  }
});

test("quiz: reveal and rate every card", async ({ page }) => {
  await page.goto("/dev/m2/quiz");
  const counter = page.getByText(/^Card 1 of \d+$/);
  await expect(counter).toBeVisible();
  const n = Number((await counter.textContent())!.match(/of (\d+)/)![1]);
  expect(n).toBeGreaterThanOrEqual(5);
  // Entities in the next prep come first.
  await expect(page.getByText("in next prep")).toBeVisible();
  for (let i = 0; i < n; i++) {
    await page.getByRole("button", { name: "Reveal answer" }).click();
    await page.getByRole("button", { name: i % 3 === 0 ? "Forgot" : "Knew it" }).click();
  }
  await expect(page.getByText(`Done. ${n} cards.`)).toBeVisible();
});

test("quiz: face-and-name card hides the name until revealed (T-06.06.05)", async ({ page }) => {
  await page.goto("/dev/m2/quiz");
  const counter = page.getByText(/^Card 1 of \d+$/);
  const n = Number((await counter.textContent())!.match(/of (\d+)/)![1]);
  for (let i = 0; i < n; i++) {
    if (await page.getByText("Who is this?").isVisible()) break;
    await page.getByRole("button", { name: "Reveal answer" }).click();
    await page.getByRole("button", { name: "Knew it" }).click();
  }
  await expect(page.getByText("Who is this?")).toBeVisible();
  await expect(page.getByRole("img", { name: "Portrait of an NPC" })).toBeVisible();
  await expect(page.getByText("Name this face")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ysolde Varn" })).toHaveCount(0);
  await page.getByRole("button", { name: "Reveal answer" }).click();
  await expect(page.getByRole("img", { name: "Portrait of Ysolde Varn" })).toBeVisible();
  await expect(page.getByRole("article")).toContainText("Ysolde Varn · Harbormaster of Duskport");
});

test("log filters by kind; digest and chronicle render", async ({ page }) => {
  await page.goto("/dev/m2/log");
  await expect(page.getByRole("region", { name: "Fights" })).toContainText("Mill ambush");
  await page.getByRole("link", { name: /^Moment 2$/ }).click();
  await expect(page).toHaveURL(/kind=moment/);
  await expect(page.getByRole("region", { name: "Timeline" }).locator("ol li")).toHaveCount(2);

  await page.goto("/dev/m2/digest");
  await expect(page.getByRole("heading", { name: "Regulars" })).toBeVisible();
  await expect(page.getByText("2×")).toBeVisible();

  await page.goto("/dev/m2/chronicle");
  const headings = page.getByRole("heading", { level: 2 });
  await expect(headings.first()).toContainText("Session 4");
  await expect(headings.nth(1)).toContainText("Session 5");
});

test("notes import: folders map to types, duplicates skipped, wikilinks counted", async ({ page }) => {
  await page.goto("/dev/m2/import");
  await expect(page.getByLabel("Type for NPCs")).toHaveValue("npc");
  await expect(page.getByLabel("Type for Places")).toHaveValue("location");
  await expect(page.getByLabel("Type for Factions")).toHaveValue("faction");
  // Duskport and Captain Marrow already exist in the sample world.
  await expect(page.getByText("3 new · 2 already in this world")).toBeVisible();
  await expect(page.getByText("already exists, skipped")).toHaveCount(2);
  await expect(page.getByText("Sister Wren")).toBeVisible();
  await page.getByLabel("Type for Places").selectOption("lore");
  await page.getByRole("button", { name: "Import 3 notes" }).click();
  await expect(page.getByRole("heading", { name: "Import finished" })).toBeVisible();
  await expect(page.getByText("Old Harbor Watch")).toBeVisible();
});

test("recap: share with players once", async ({ page }) => {
  await page.goto("/dev/m2/recap");
  await expect(page.getByText(/Not shared yet\. Sharing puts it in the player portal/)).toBeVisible();
  await page.getByRole("button", { name: "Share with players" }).click();
  await expect(page.getByText(/Players can read it under Recaps\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Share with players" })).toHaveCount(0);
});
