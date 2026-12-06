import { expect, test } from "@playwright/test";

async function openNotes(page: import("@playwright/test").Page) {
  const notes = page.getByRole("button", { name: "Notes", exact: true });
  if (await notes.isVisible()) await notes.click();
  else await page.getByRole("tab", { name: /Notes/ }).click();
}

test("an unsent quick note survives a reload, and clears once saved", async ({ page }) => {
  await page.goto("/dev/m1/cockpit");
  await openNotes(page);
  const box = page.getByLabel("Quick note");
  await expect(async () => {
    await box.fill("Rook owes the ferryman 3 gp");
    await page.waitForFunction(() => Object.keys(localStorage).some((k) => k.startsWith("dmtool:note-draft:")), null, { timeout: 1000 });
  }).toPass();
  await page.reload();
  await openNotes(page);
  await expect(page.getByLabel("Quick note")).toHaveValue("Rook owes the ferryman 3 gp");
  await page.getByRole("button", { name: "Note", exact: true }).click();
  await expect(page.getByLabel("Quick note")).toHaveValue("");
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("dmtool:note-draft:")))).toEqual([]);
});
