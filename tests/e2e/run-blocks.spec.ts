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

  test("Off script! gives 3 responses and swaps in a reskinned spare", async ({ page }) => {
    await page.goto("/dev/m1/cockpit/blocks", { waitUntil: "networkidle" });
    // Always open: left column on a laptop, under the block on a phone (note on #343). No toggle button.
    await expect(page.getByRole("button", { name: "Off-script!" })).toHaveCount(0);
    const panel = page.getByRole("region", { name: "Off script!" });
    await panel.getByLabel("What did the players do?").fill("They set the warehouse on fire");
    await panel.getByRole("button", { name: "3 ways the world responds" }).click();
    await expect(panel.getByText("The fire spreads")).toBeVisible();
    await expect(panel.getByRole("listitem")).toHaveCount(3);

    await panel.getByRole("tab", { name: /Spare blocks/ }).click();
    await panel.getByRole("button", { name: "Reskin" }).click();
    await expect(panel.getByLabel("Reskinned name")).toHaveValue("Guild toll at the mill gate");
    // The reskin can be changed before it's swapped in (card #426).
    await panel.getByLabel("Reskinned name").fill("Toll at the north gate");
    await panel.getByRole("button", { name: "Swap in reskinned" }).click();
    await expect(page.getByRole("article", { name: "Block in play" }).getByRole("heading", { name: "Toll at the north gate" })).toBeVisible();

    await panel.getByRole("tab", { name: "Instant details" }).click();
    await expect(panel.getByRole("button", { name: "NPC" })).toBeVisible();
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
  // Note on #388: the left column resizes like the right one, and Tonight's plan and
  // Secrets stay in view under the block card on a laptop, even on a short screen.
  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 712 }]) {
    test(`laptop ${size.width}x${size.height}: agenda panels in view, left column resizes`, async ({ page, isMobile }) => {
      test.skip(isMobile, "laptop layout");
      await page.setViewportSize(size);
      await page.goto("/dev/m1/cockpit/blocks", { waitUntil: "networkidle" });
      // Even with the block card dragged to its biggest, the panes keep their room.
      await page.evaluate(() => localStorage.setItem("dmt-run-split", "0.8"));
      await page.reload({ waitUntil: "networkidle" });
      for (const name of ["Tonight's plan", "Secrets, clues and threads"]) {
        const panel = page.locator(`[data-panel="${name}"]`);
        await expect(panel).toBeInViewport({ ratio: 0.9 });
        expect((await panel.boundingBox())!.height).toBeGreaterThan(110);
      }
      expect(await page.evaluate(() => document.scrollingElement!.scrollHeight <= window.innerHeight + 1)).toBe(true);

      const left = page.getByTestId("run-left");
      const before = (await left.boundingBox())!.width;
      const handle = page.getByRole("separator", { name: "Resize the left column" });
      const h = (await handle.boundingBox())!;
      await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
      await page.mouse.down();
      await page.mouse.move(h.x + h.width / 2 + 100, h.y + h.height / 2, { steps: 5 });
      await page.mouse.up();
      await expect.poll(async () => (await left.boundingBox())!.width).toBeGreaterThan(before + 80);
      const dragged = Number(await handle.getAttribute("aria-valuenow"));
      await handle.focus();
      await page.keyboard.press("ArrowLeft");
      await expect(handle).toHaveAttribute("aria-valuenow", String(dragged - 24));
      expect(await page.evaluate(() => Number(localStorage.getItem("dmtool:run-left")))).toBeGreaterThan(260);
    });
  }
});
