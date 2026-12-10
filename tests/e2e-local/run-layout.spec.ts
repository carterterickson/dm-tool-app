import { expect, test } from "@playwright/test";

// Note on #343: on a laptop, Run fits the screen (no page scroll) with Off script always in the left
// column, Twist on the block card, and tonight's plan, secrets and living world beside the block.
// The sample world plans session 4 with two spares. Players and Settings both offer "Preview as a player".
test("Run fits the screen, Off script is always there, spares can be swapped in", async ({ page, isMobile }) => {
  await page.goto("/worlds");
  await page.getByRole("button", { name: /Load sample world|Reset sample world/ }).click();
  await page.waitForURL(/\/w\/[^/]+\/c\//, { timeout: 60_000 });

  await page.goto("/sample/s/4/run");
  const card = page.getByRole("article", { name: "Block in play" });
  await expect(card).toBeVisible();
  await expect(card.getByRole("button", { name: "Twist" })).toBeVisible();
  const off = page.getByRole("region", { name: "Off script!" });
  await expect(off).toBeVisible();
  await expect(page.getByRole("button", { name: "Off-script!" })).toHaveCount(0);
  // Blocks are the scenes (note on #400): no Scene tab, no second Spares list.
  await expect(page.getByRole("navigation", { name: "Run screen panes" }).getByRole("button", { name: /^Scene/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Spares", exact: true })).toHaveCount(0);

  // Instant details: every label stays inside its button.
  await off.getByRole("tab", { name: "Instant details" }).click();
  for (const b of await off.getByRole("button", { name: /^(NPC|Place|Rumor|Encounter|Complication)$/ }).all()) {
    const spill = await b.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(spill).toBe(false);
  }

  if (!isMobile) {
    // A common laptop screen (MacBook Air class). Shorter screens can drag the divider under the card.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: /^Agenda/ }).click();
    for (const name of ["Tonight's plan", "Secrets, clues and threads", "The living world"]) {
      await expect(page.locator(`[data-panel="${name}"]`)).toBeInViewport();
    }
    await expect(card).toBeInViewport();
    const scrolls = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 1);
    expect(scrolls).toBe(false);
  }

  // Two spares in the sample; swapping one in puts it in tonight's list.
  await off.getByRole("tab", { name: "Spare blocks (2)" }).click();
  await off.getByRole("button", { name: "Swap in now" }).first().click();
  await expect(card.getByRole("heading", { name: "Follow the wet footprints" })).toBeVisible();
});

test("Preview as a player works from Players and Settings before anyone joins, with a character sheet", async ({ page }) => {
  await page.goto("/worlds");
  await page.getByRole("button", { name: /Load sample world|Reset sample world/ }).click();
  await page.waitForURL(/\/w\/[^/]+\/c\//, { timeout: 60_000 });

  await page.goto("/sample/c/players");
  await page.getByRole("link", { name: "Preview as a player" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Previewing as" })).toBeVisible();
  await page.getByRole("link", { name: /Exit/ }).click();
  await expect(page).toHaveURL(/\/players$/);

  // Settings previews as a sample character nobody plays yet, so its sheet shows (note on #390).
  await page.goto("/sample/w/settings");
  await page.getByRole("region", { name: "Players" }).getByRole("link", { name: "Preview" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Brannoc Ashby" })).toBeVisible();
  await page.getByRole("link", { name: "Character" }).first().click();
  await expect(page.getByRole("heading", { name: "Brannoc Ashby" }).first()).toBeVisible();
  await expect(page.getByLabel("What they want most right now")).toHaveValue("Clear his father's name");
});
