import { expect, test } from "@playwright/test";

// Run around blocks (Stage 4), on the dev preview with in-memory actions.
test.describe("Run around blocks", () => {
  test("outcome taps move to the next block and bookmark it", async ({ page }) => {
    await page.goto("/dev/m1/cockpit/blocks", { waitUntil: "networkidle" });
    const card = page.getByRole("article", { name: "Block in play" });
    await expect(card.getByRole("heading", { name: "Ashes at the mill" })).toBeVisible();
    await expect(card.getByText("Grey smoke still curls")).toBeVisible();
    await expect(card.getByText("Secret · DM only")).toBeVisible();
    // The variant's own answers show too (Investigate · Crime scene → Three clues).
    await expect(card.getByText("Three clues")).toBeVisible();
    await card.getByRole("button", { name: /The thugs run them off/ }).click();
    await expect(card.getByRole("heading", { name: "Chase through the fish market" })).toBeVisible();
    await expect(card.getByText("Bookmarked. Note?")).toBeVisible();
  });

  test("Off script! gives 3 responses and swaps in a reskinned spare", async ({ page, isMobile }) => {
    // The laptop run also checks keep-open, Look up and Fight!: a long walk through one panel.
    test.slow(!isMobile);
    await page.goto("/dev/m1/cockpit/blocks", { waitUntil: "networkidle" });
    // Laptop guide: Off script! opens from the left column (#464). Phone: always open under the block.
    if (!isMobile) await page.getByRole("button", { name: "Off script!" }).click();
    const panel = page.getByRole("region", { name: "Off script!" });
    await panel.getByLabel("What did the players do?").fill("They set the warehouse on fire");
    await panel.getByRole("button", { name: "3 ways the world responds" }).click();
    await expect(panel.getByText("The fire spreads")).toBeVisible();
    await expect(panel.getByRole("listitem")).toHaveCount(3);
    // Closing Off script! keeps its responses on the laptop guide (Codex on #527).
    if (!isMobile) {
      await page.getByRole("button", { name: "Off script!" }).click();
      await expect(panel).toBeHidden();
      await page.getByRole("button", { name: "Off script!" }).click();
      await expect(panel.getByText("The fire spreads")).toBeVisible();
    }

    await panel.getByRole("tab", { name: /Spare blocks/ }).click();
    await panel.getByRole("button", { name: "Reskin" }).click();
    await expect(panel.getByLabel("Reskinned name")).toHaveValue("Guild toll at the mill gate");
    // The reskin can be changed before it's swapped in (card #426).
    await panel.getByLabel("Reskinned name").fill("Toll at the north gate");
    await panel.getByRole("button", { name: "Swap in reskinned" }).click();
    await expect(page.getByRole("article", { name: "Block in play" }).getByRole("heading", { name: "Toll at the north gate" })).toBeVisible();

    await panel.getByRole("tab", { name: "Instant details" }).click();
    await expect(panel.getByRole("button", { name: "NPC" })).toBeVisible();
    // A "From your world first" pick opens in Look up on the laptop guide (Codex on #527).
    if (!isMobile) {
      await panel.getByRole("button", { name: "NPC" }).click();
      const pick = panel.getByText("From your world first:").locator("..").getByRole("button").first();
      const name = (await pick.innerText()).trim();
      await pick.click();
      await expect(page.getByRole("button", { name: /Wiki, rules, NPCs/ })).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator('[data-popover]').or(page.locator("body > div.fixed")).filter({ visible: true }).getByText(name).first()).toBeVisible();
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Off script!" }).click();
      await panel.getByRole("tab", { name: "Instant details" }).click();
    }
    // An improvised encounter's Fight! opens the combat screen on the laptop guide (Codex on #527).
    if (!isMobile) {
      await panel.getByRole("button", { name: "Encounter" }).click();
      await panel.getByRole("button", { name: "Fight!" }).click();
      await expect(page.getByTestId("combat-screen")).toBeVisible();
      // The tracker's own End combat also goes back to the guide (Codex on #527).
      const tracker = page.getByTestId("combat-screen").getByRole("region", { name: "Combat" });
      await tracker.getByRole("button", { name: "Start combat" }).click();
      await tracker.getByRole("button", { name: "End combat" }).click();
      await expect(page.getByTestId("combat-screen")).toHaveCount(0);
    }
  });

  test("lore moments: planned reveal, fitting links and Reveal; Twist on the block card", async ({ page, isMobile }) => {
    await page.goto("/dev/m1/cockpit/blocks", { waitUntil: "networkidle" });
    if (isMobile) await page.getByText("Lore moments and wiki").click();
    const lore = page.getByRole("region", { name: "Lore moments" });
    await expect(lore.getByText("Planned reveal, due now")).toBeVisible();
    await expect(lore.getByRole("list", { name: "Fits this block" }).getByText("Ysolde Varn")).toBeVisible();
    await lore.getByRole("button", { name: "Reveal Ysolde Varn to players" }).click();
    await expect(lore.getByRole("button", { name: "Reveal Ysolde Varn to players" })).toHaveText("Revealed ✓");
    // Twist sits on the block card where it's found at a glance (note on #343).
    const card = page.getByRole("article", { name: "Block in play" });
    await card.getByRole("button", { name: "Twist" }).click();
    const twists = card.getByRole("region", { name: "Twists" });
    await expect(twists.getByText("Lamp oil on her boots", { exact: true })).toBeVisible();
    // "Use this" says what it does and saves once, through the session log (note on #388).
    await expect(twists.getByText("tonight's session log")).toBeVisible();
    await twists.getByRole("button", { name: /^Use this twist/ }).first().click();
    await expect(twists.getByRole("button", { name: /in tonight's log$/ })).toHaveCount(1);
    await expect(twists.getByText("✓ In tonight's log")).toBeVisible();
    // A twist can be changed before it goes in the log (card #426).
    await twists.getByRole("button", { name: /^Edit twist/ }).first().click();
    const box = twists.getByRole("textbox", { name: /^Edit twist/ });
    await box.fill("The governor's seal is a forgery.");
    await twists.getByRole("button", { name: /^Use this twist/ }).first().click();
    await expect(twists.getByRole("button", { name: /in tonight's log$/ })).toHaveCount(2);
    await expect(box).toHaveCount(0);
    // The card shows what went in the log (review on #490).
    await expect(twists.getByText("The governor's seal is a forgery.")).toBeVisible();
  });
  // Carter's pick on #464: a guided Run on the laptop. Contents on the left, the block as a book in
  // the middle, Up next on the right, no tabs; combat opens full screen.
  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 712 }]) {
    test(`laptop ${size.width}x${size.height}: guided Run fits the screen with tall Up next panels`, async ({ page, isMobile }) => {
      test.skip(isMobile, "laptop layout");
      await page.setViewportSize(size);
      await page.goto("/dev/m1/cockpit/blocks", { waitUntil: "networkidle" });
      await expect(page.getByRole("navigation", { name: "Run screen panes" })).toHaveCount(0);
      for (const col of ["run-left", "run-middle", "run-right"]) await expect(page.getByTestId(col)).toBeInViewport({ ratio: 0.9 });
      expect(await page.evaluate(() => document.scrollingElement!.scrollHeight <= window.innerHeight + 1)).toBe(true);
      // The story panels get the column's height, not 150px boxes.
      const secrets = page.locator('[data-panel="Secrets, clues and threads"]');
      await expect(secrets).toBeVisible();
      expect((await secrets.boundingBox())!.height).toBeGreaterThan(220);
      // Quick checks: the line to say, and who notices without rolling.
      const checks = page.getByRole("list", { name: "Quick checks" });
      await expect(checks.getByText("Lamp-oil footprints lead down to the water.")).toBeVisible();
      await expect(checks.getByText("Notice without rolling:")).toBeVisible();
      await checks.getByRole("button", { name: "Told them" }).first().click();
      await expect(checks.getByRole("button", { name: "✓ Told them" })).toHaveCount(1);
      // Leads: how the table finds the way on, by channel, ticked once given; then a push if they stall.
      const leads = page.getByRole("list", { name: "Leads" });
      await expect(leads.getByText("Mara Vey says")).toBeVisible();
      await expect(leads.getByText("Lamp oil, thick on the wet boards")).toBeVisible();
      await leads.getByRole("button", { name: "Given" }).first().click();
      await expect(leads.getByRole("button", { name: "✓ Given" })).toHaveCount(1);
      await expect(page.getByRole("list", { name: "If things stall" }).getByText(/mill wheel groans/)).toBeVisible();
      // Ticks from both lists survive a reload (they share one saved list).
      await page.reload({ waitUntil: "networkidle" });
      await expect(page.getByRole("list", { name: "Quick checks" }).getByRole("button", { name: "✓ Told them" })).toHaveCount(1);
      await expect(page.getByRole("list", { name: "Leads" }).getByRole("button", { name: "✓ Given" })).toHaveCount(1);
      // Where the party is stays in reach (Codex on #527).
      await expect(page.getByTestId("run-left").getByText("Party is at")).toBeAttached();
      // The app menu folds to icons on Run.
      expect(await page.evaluate(() => document.documentElement.dataset.rail)).toBe("icons");
    });
  }

  test("phone: Up next under the block card has quick checks, leads and the stall push", async ({ page, isMobile }) => {
    test.skip(!isMobile, "phone layout");
    await page.goto("/dev/m1/cockpit/blocks", { waitUntil: "networkidle" });
    const next = page.getByRole("region", { name: "Up next" });
    await expect(next.getByRole("list", { name: "Quick checks" }).getByText("Lamp-oil footprints lead down to the water.")).toBeVisible();
    const leads = next.getByRole("list", { name: "Leads" });
    await expect(leads.getByText("Mara Vey says")).toBeVisible();
    await leads.getByRole("button", { name: "Given" }).first().click();
    await expect(leads.getByRole("button", { name: "✓ Given" })).toHaveCount(1);
    await expect(next.getByRole("list", { name: "If things stall" })).toContainText("mill wheel groans");
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });

  test("laptop: guide popovers keep the table display (high contrast, large text)", async ({ page, isMobile }) => {
    test.skip(isMobile, "laptop layout");
    await page.addInitScript(() => localStorage.setItem("dmtool:table-mode", JSON.stringify({ look: "contrast", large: true })));
    await page.goto("/dev/m1/cockpit/blocks", { waitUntil: "networkidle" });
    // Popovers live on the page body, outside the cockpit: they still take its table mode (Codex on #527).
    await page.getByRole("button", { name: /Wiki, rules, NPCs/ }).click();
    const panel = page.locator("body > div.fixed").filter({ visible: true }).first();
    await expect(panel).toHaveClass(/table-contrast/);
    await expect(panel).toHaveClass(/table-large/);
    await expect.poll(() => panel.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(0, 0, 0)");
  });

  test("laptop: look-up, note and combat open from the guide", async ({ page, isMobile }) => {
    test.skip(isMobile, "laptop layout");
    await page.goto("/dev/m1/cockpit/blocks", { waitUntil: "networkidle" });
    // "/" opens the look-up in the left column.
    await page.keyboard.press("/");
    await expect(page.getByRole("button", { name: /Wiki, rules, NPCs/ })).toHaveAttribute("aria-expanded", "true");
    // The panel overlays the guide instead of being clipped to the left column (Codex on #527).
    const look = page.getByRole("searchbox").or(page.getByRole("textbox")).filter({ visible: true }).first();
    await expect(look).toBeInViewport({ ratio: 1 });
    const left = (await page.getByTestId("run-left").boundingBox())!;
    expect(await page.evaluate(() => [...document.body.children].some((el) => el.classList.contains("fixed") && el.getBoundingClientRect().width > 400))).toBe(true);
    expect(await page.getByTestId("run-left").evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect(left.width).toBeLessThan(400);
    // An NPC's attitude survives closing and reopening Look up (Codex on #527).
    await page.getByLabel("Search lore and rules").fill("Ysolde");
    await page.getByLabel("Search lore and rules").press("Enter");
    const meter = page.getByRole("group", { name: "Ysolde Varn's attitude" });
    await expect(meter).toContainText("wary");
    // A looked-up entry can be revealed to players from its pinned card (Codex on #527).
    const lookPanel = page.locator("body > div.fixed").filter({ visible: true }).first();
    await expect(lookPanel.getByRole("button", { name: "Reveal Ysolde Varn to players" })).toBeVisible();
    await meter.getByRole("button", { name: "Warmer" }).click();
    await expect(meter).toContainText("neutral");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /Wiki, rules, NPCs/ }).click();
    await expect(meter).toContainText("neutral");
    // An NPC with no roleplay notes keeps its new attitude too.
    await page.getByLabel("Search lore and rules").first().fill("Brann");
    await page.getByLabel("Search lore and rules").first().press("Enter");
    const brann = page.getByRole("group", { name: "Brann Kettle's attitude" });
    await brann.getByRole("button", { name: "Warmer" }).click();
    await expect(brann).toContainText("friendly");
    await brann.getByRole("button", { name: "Warmer" }).click();
    await expect(brann).toContainText("allied");
    await page.keyboard.press("Escape");
    // Add note sits on the top row and shows tonight's log.
    await page.getByRole("button", { name: "Add note" }).click();
    await expect(page.getByRole("heading", { name: "Tonight's log" })).toBeVisible();
    await page.keyboard.press("Escape");
    // Combat is always on the top row, even in a block with no foes (Codex on #527).
    await page.getByRole("button", { name: "⚔ Combat" }).click();
    await expect(page.getByTestId("combat-screen")).toBeVisible();
    // "/" in a fight goes to the combat look-up, not the hidden guide one (Codex on #527).
    await page.keyboard.press("/");
    await expect(page.getByTestId("combat-screen").getByLabel("Search lore and rules")).toBeFocused();
    // The combat look-up shows the attitude changed in the guide (Codex on #527).
    await expect(page.getByTestId("combat-screen").getByRole("group", { name: "Ysolde Varn's attitude" })).toContainText("neutral");
    await page.getByTestId("combat-screen").getByRole("button", { name: "Back to the guide" }).click();
    // Set the scene's ambient sound shows in the guide; the TV sender stays mounted while its popover is closed (Codex on #527).
    await page.getByRole("article", { name: "Block in play" }).getByRole("button", { name: "Set the scene" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Scene set" })).toContainText("ambient on");
    await page.getByRole("button", { name: "TV" }).click();
    const tv = page.locator('[data-popover="TV"]');
    await expect(tv).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tv).toBeHidden();
    await expect(tv).toHaveCount(1);
    // Random tables roll from the top row too.
    await page.getByRole("button", { name: "Roll", exact: true }).click();
    await expect(page.getByRole("region", { name: "Roll a table" })).toBeVisible();
    // A roll's result stays when Roll closes and opens again (Codex on #527).
    await page.getByRole("button", { name: "Roll on table" }).click();
    const result = await page.getByTestId("cockpit-roll-result").innerText();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Roll", exact: true }).click();
    await expect(page.getByTestId("cockpit-roll-result")).toHaveText(result);
    await page.keyboard.press("Escape");
    // The next block starts at its top (Codex on #527).
    const mid = page.getByTestId("run-middle");
    await mid.evaluate((el) => (el.scrollTop = el.scrollHeight));
    expect(await mid.evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
    await page.getByRole("article", { name: "Block in play" }).getByRole("button", { name: /They find the ledger page/ }).click();
    await expect.poll(() => mid.evaluate((el) => el.scrollTop)).toBe(0);
    await page.getByRole("button", { name: /Ashes at the mill/ }).first().click();
    // A block with foes offers Start combat; it opens full screen and closes again.
    const card = page.getByRole("article", { name: "Block in play" });
    await card.getByRole("button", { name: /The thugs run them off/ }).click();
    await page.getByRole("button", { name: "Start combat" }).click();
    const screen = page.getByTestId("combat-screen");
    await expect(screen.getByRole("heading", { name: /^Combat/ })).toBeVisible();
    // A monster's name opens its stat block beside the fight (Codex on #527).
    await screen.getByPlaceholder(/^Add monster/).fill("goblin warrior");
    await screen.getByRole("button", { name: /^Goblin Warrior/ }).first().click();
    await screen.getByRole("button", { name: /^Goblin Warrior/ }).first().click();
    await expect(screen.getByRole("complementary", { name: "Look up" }).getByRole("article", { name: "Goblin Warrior stat block" })).toBeVisible();
    await screen.getByRole("button", { name: "Back to the guide" }).click();
    await expect(screen).toHaveCount(0);
  });
});
