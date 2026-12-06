import { expect, test } from "@playwright/test";

test("the session guide is readable signed out and walks the five steps", async ({ page }) => {
  await page.goto("/guide");
  await expect(page).toHaveURL(/\/guide$/);
  await expect(page.getByRole("heading", { name: "How to run a session" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Set up once", "Prep (about 30 minutes)", "Run the table", "Debrief (5 minutes, right after)", "Recap and remember"]);
});

test("an empty world's lore page offers the first moves", async ({ page }) => {
  await page.goto("/dev/m1/lore/empty");
  await expect(page.getByText("This world has no lore yet", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "New NPC" })).toHaveAttribute("href", /\/lore\/new\?type=npc$/);
  await expect(page.getByRole("link", { name: "New Place" })).toHaveAttribute("href", /\/lore\/new\?type=location$/);
  await expect(page.getByRole("link", { name: "Import notes" })).toHaveAttribute("href", /\/import$/);
});
