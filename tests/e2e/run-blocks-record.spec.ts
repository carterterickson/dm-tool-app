import { expect, test } from "@playwright/test";

// Run around blocks + Record together: outcome taps (bookmarks) while the table is recording.
test.use({
  launchOptions: {
    ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  },
  permissions: ["microphone"],
});

test("recording keeps going while outcome taps move through tonight's blocks", async ({ page }) => {
  await page.goto("/dev/m1/cockpit/blocks", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Record" }).click();
  await expect(page.getByRole("button", { name: /^Stop recording/ })).toBeVisible();

  const card = page.getByRole("article", { name: "Block in play" });
  await card.getByRole("button", { name: /The thugs run them off/ }).click();
  await expect(card.getByRole("heading", { name: "Chase through the fish market" })).toBeVisible();
  await expect(card.getByText("Bookmarked. Note?")).toBeVisible();
  // Still recording after the tap and the block change.
  const stop = page.getByRole("button", { name: /^Stop recording \(0:0\d so far\)/ });
  await expect(stop).toBeVisible();
  await stop.click();
  await expect(page.getByRole("button", { name: "Record" })).toBeVisible();
});
