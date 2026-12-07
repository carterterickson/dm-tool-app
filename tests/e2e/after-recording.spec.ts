import { expect, test } from "@playwright/test";

// A fake microphone: Chromium feeds a test tone and grants access without a prompt.
test.use({
  launchOptions: {
    ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  },
  permissions: ["microphone"],
});

test("record in Run, then transcribe on this laptop in After", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  await page.getByRole("button", { name: "Record" }).click();
  const stop = page.getByRole("button", { name: /^Stop recording \(0:0\d so far\)/ });
  await expect(stop).toBeVisible();
  await page.waitForTimeout(3000);
  await stop.click();
  await expect(page.getByRole("button", { name: "Record" })).toBeVisible();

  await page.goto("/dev/m2/after");
  const rec = page.getByRole("region", { name: "Recording on this laptop" });
  await expect(rec).toContainText("1 part");
  await rec.getByRole("button", { name: "Transcribe on this laptop" }).click();
  await expect(rec.getByText("Transcript ready.")).toBeVisible();
  await expect(page.getByLabel(/^Transcript/)).toHaveValue(/DM: \(preview\) [2-4] seconds of table talk\./);
  await expect(rec.getByRole("button", { name: "Use the transcript again" })).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await rec.getByRole("button", { name: "Delete recording" }).click();
  await expect(page.getByText("No recording of this session on this laptop.")).toBeVisible();
});
