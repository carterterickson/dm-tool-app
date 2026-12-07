import { expect, test } from "@playwright/test";

// Attendance moved off Prep (Carter, Dec 7): Start session asks who's at the table.
test("start session popup: everyone starts Here; mark one away and one late", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  await expect(page.getByRole("region", { name: "Attendance" })).toHaveCount(0);
  await page.getByRole("button", { name: "Start session" }).first().click();
  const dlg = page.getByRole("dialog", { name: "Who's at the table?" });
  await expect(dlg).toBeVisible();
  const rook = dlg.getByRole("group", { name: "Rook attendance" });
  await expect(rook.getByRole("button", { name: "Here" })).toHaveAttribute("aria-pressed", "true");
  await rook.getByRole("button", { name: "Away" }).click();
  await expect(rook.getByRole("button", { name: "Away" })).toHaveAttribute("aria-pressed", "true");
  await dlg.getByRole("group", { name: "Mira attendance" }).getByRole("button", { name: "Late" }).click();
  await expect(dlg).toContainText("Rook");
  await expect(dlg.locator('input[name^="at:"][value="absent"]')).toHaveCount(1);
  await expect(dlg.locator('input[name^="at:"][value="late"]')).toHaveCount(1);
  // Buttons line up even with a long PC name, and the popup fits the screen.
  const rights = await dlg.getByRole("group").evaluateAll((gs) => gs.map((g) => Math.round(g.getBoundingClientRect().right)));
  expect(new Set(rights).size).toBe(1);
  const box = (await dlg.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await dlg.getByRole("button", { name: "Not yet" }).click();
  await expect(dlg).toBeHidden();
});

test("party reference notes who came late last time and who needs a spotlight moment", async ({ page, isMobile }) => {
  await page.goto("/dev/m1/prep");
  await page.getByRole("navigation", { name: "Prep steps" }).getByRole("button", { name: /^The PCs/ }).click();
  if (isMobile) await page.getByRole("button", { name: "Reference", exact: true }).click();
  const party = page.getByRole("region", { name: "The party" }).first();
  await expect(party.getByRole("listitem").filter({ hasText: "Mira" }).first()).toContainText("late last time");
  await expect(party.getByRole("listitem").filter({ hasText: "Tamsin" }).first()).toContainText("needs a spotlight moment");
});
