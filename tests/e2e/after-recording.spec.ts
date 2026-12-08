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
  // exact: a loose "Record" also matches "Stop recording…" and "Saving the recording", which let
  // the test leave the page before the last part reached IndexedDB (the old CI flake).
  await expect(page.getByRole("button", { name: "Record", exact: true })).toBeVisible();

  await page.goto("/dev/m2/after");
  const rec = page.getByRole("region", { name: "Recording on this laptop" });
  // On failure, say what the page showed and what IndexedDB held.
  await expect(rec)
    .toContainText("1 part", { timeout: 10_000 })
    .catch(async (e) => {
      const box = await page.locator("main").innerText().catch(() => "(no main)");
      const stored = await page.evaluate(
        () =>
          new Promise<string>((res) => {
            const open = indexedDB.open("dm-tool-recordings");
            open.onerror = () => res("open failed");
            open.onsuccess = () => {
              const db = open.result;
              if (!db.objectStoreNames.contains("parts")) return res("no parts store");
              const all = db.transaction("parts").objectStore("parts").getAll();
              all.onsuccess = () => res(JSON.stringify(all.result.map((p: { sessionId: string; n: number; ms: number; blob: Blob }) => ({ s: p.sessionId, n: p.n, ms: p.ms, bytes: p.blob.size }))));
              all.onerror = () => res("read failed");
            };
          }),
      );
      throw new Error(`${(e as Error).message}\n--- page text ---\n${box.slice(0, 1500)}\n--- IndexedDB parts ---\n${stored}`);
    });
  await rec.getByRole("button", { name: "Transcribe on this laptop" }).click();
  await expect(rec.getByText("Transcript ready.")).toBeVisible();
  await expect(page.getByLabel(/^Transcript/)).toHaveValue(/DM: \(preview\) [2-4] seconds of table talk\./);
  await expect(rec.getByRole("button", { name: "Use the transcript again" })).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await rec.getByRole("button", { name: "Delete recording" }).click();
  await expect(page.getByText("No recording of this session on this laptop.")).toBeVisible();
});
