import { expect, test } from "@playwright/test";
import { IDEAS } from "@/features/start/ideas";

/**
 * Review #408: the start situation has an AI button that writes from the pitch, and the idea
 * picker has 27 vibes in a grouped, searchable dropdown (no chips). Uses the dev preview with
 * canned AI, so it needs no key or database.
 */
test("Start a campaign: more vibes in a grouped dropdown, AI writes the start from the pitch", async ({ page }) => {
  await page.goto("/dev/m2/start-ai");
  const picker = page.getByTestId("idea-picker");
  await expect(picker.getByTestId("idea-count")).toHaveText("810 ideas in 27 vibes");

  // Vibe: a dropdown with group headings and search, not a row of chips.
  await picker.getByRole("button", { name: /^Vibe:/ }).click();
  await expect(picker.getByRole("option")).toHaveCount(27);
  await expect(picker.getByText("Dark and scary", { exact: true })).toBeVisible();
  await picker.getByRole("textbox", { name: "Search Vibe" }).fill("vamp");
  await picker.getByRole("option", { name: /^Gothic and vampires/ }).click();
  await expect(picker.getByTestId("idea-count")).toHaveText("30 ideas in this vibe");
  await picker.getByRole("button", { name: /Random idea/ }).click();
  const idea = (await picker.getByTestId("idea-text").textContent())!.trim();
  expect(IDEAS.gothic).toContain(idea);

  // AI start situation, written from the pitch: three options, picking one fills the box.
  const ai = page.getByTestId("start-ai");
  await ai.getByRole("button", { name: "Write it from my pitch" }).click();
  const options = ai.getByRole("group", { name: "AI suggestions" }).locator("button[aria-pressed]");
  await expect(options).toHaveCount(3);
  await options.first().click();
  await expect(page.locator("#start-situation")).toHaveValue(/salt barge burns/);
  await expect(ai.getByText("✓ In use")).toBeVisible();

  // With no pitch, the button says so and points back to the pitch.
  await page.locator("#start-pitch-text").fill("");
  await expect(ai.getByRole("button", { name: "Three more" }).first()).toBeVisible();
  await expect(ai.getByText("Tip: write a pitch first")).toBeVisible();
});
