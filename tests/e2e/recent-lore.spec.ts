import { expect, test } from "@playwright/test";

test("favorite and recently viewed lore show above the lore list", async ({ page }) => {
  await page.goto("/dev/m1/lore");
  await expect(page.getByRole("navigation", { name: "Recently viewed" })).toHaveCount(0);

  await page.goto("/dev/m1/entity");
  const star = page.getByRole("button", { name: "Add to favorites" });
  await expect(async () => {
    await star.click({ timeout: 1000 });
    await expect(page.getByRole("button", { name: "Remove from favorites" })).toBeVisible({ timeout: 1000 });
  }).toPass();

  await page.goto("/dev/m1/lore");
  await expect(page.getByRole("navigation", { name: "Favorites" }).getByRole("link", { name: /Ysolde Varn/ })).toBeVisible();
  // A favorite isn't repeated under recently viewed.
  await expect(page.getByRole("navigation", { name: "Recently viewed" })).toHaveCount(0);
});

test("opening an entity adds it to recently viewed", async ({ page }) => {
  await page.goto("/dev/m1/entity");
  await page.waitForFunction(() => Object.keys(localStorage).some((k) => k.startsWith("dmtool:recent:")));
  await page.goto("/dev/m1/lore");
  await expect(page.getByRole("navigation", { name: "Recently viewed" }).getByRole("link", { name: /Ysolde Varn/ })).toBeVisible();
});

test("recently viewed shows the last 10 and never scrolls sideways on a laptop", async ({ page, isMobile }) => {
  const W = "00000000-0000-4000-8000-000000000001";
  const ids = [10, 11, 12, 20, 21, 22, 30, 40, 50, 51, 52, 60];
  const seen = ids.map((n) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, name: `x${n}`, type: "npc" }));
  await page.goto("/dev/m1/lore");
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [`dmtool:recent:${W}`, JSON.stringify(seen)]);
  await page.reload();
  const row = page.getByRole("navigation", { name: "Recently viewed" }).getByRole("list");
  await expect(row.getByRole("link")).toHaveCount(10);
  if (!isMobile) {
    const sideways = await row.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(sideways).toBeLessThanOrEqual(0);
  }
});
