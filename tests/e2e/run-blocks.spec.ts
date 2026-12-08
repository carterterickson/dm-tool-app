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
    await expect(panel.getByText("Reskinned: Guild toll at the mill gate")).toBeVisible();
    await panel.getByRole("button", { name: "Swap in reskinned" }).click();
    await expect(page.getByRole("article", { name: "Block in play" }).getByRole("heading", { name: "Guild toll at the mill gate" })).toBeVisible();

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
    // Log it saves once, through the session log.
    await twists.getByRole("button", { name: "Log it" }).first().click();
    await expect(twists.getByRole("button", { name: "Logged ✓" })).toHaveCount(1);
  });
});
