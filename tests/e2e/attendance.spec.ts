import { expect, test } from "@playwright/test";

test("attendance: mark a player away and late, and see the prep note", async ({ page }) => {
  await page.goto("/dev/m1/prep");
  const table = page.getByRole("region", { name: "Attendance" });
  const rook = table.getByRole("group", { name: "Rook attendance" });
  await expect(async () => {
    await rook.getByRole("button", { name: "Away" }).click({ timeout: 1000 });
    await expect(rook.getByRole("button", { name: "Away" })).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
  await table.getByRole("group", { name: "Mira attendance" }).getByRole("button", { name: "Late" }).click();
  await expect(table.getByRole("note")).toContainText("Away: Rook.");
  await expect(table).toContainText("Late: Mira.");
  await expect(table).toContainText("Saved");
});

test("party block notes who came late last time and who needs a spotlight moment", async ({ page }) => {
  await page.goto("/dev/m1/prep");
  const party = page.getByRole("region", { name: "Player characters" });
  await expect(party.getByRole("listitem").filter({ hasText: "Mira" })).toContainText("late last time");
  await expect(party.getByRole("listitem").filter({ hasText: "Tamsin" })).toContainText("needs a spotlight moment");
  await expect(party.getByRole("listitem").filter({ hasText: "Rook" })).not.toContainText("last time");
});

test("prep layout: tabs don't scroll, attendance buttons line up with a long name, page fits", async ({ page }) => {
  await page.goto("/dev/m1/prep");
  const tabs = page.getByRole("navigation", { name: "Session pages" });
  expect(await tabs.evaluate((n) => n.scrollHeight - n.clientHeight)).toBe(0);
  const groups = page.getByRole("region", { name: "Attendance" }).getByRole("group");
  await expect(groups).toHaveCount(4);
  const rights = await groups.evaluateAll((gs) => gs.map((g) => Math.round(g.getBoundingClientRect().right)));
  expect(new Set(rights).size).toBe(1);
  const tops = await groups.evaluateAll((gs) => gs.map((g) => Math.round(g.getBoundingClientRect().top - g.closest("li")!.getBoundingClientRect().top)));
  expect(tops.every((t) => t <= 8)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
