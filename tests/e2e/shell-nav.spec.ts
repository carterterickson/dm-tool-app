import { expect, test } from "@playwright/test";

// App shell navigation (navigation audit, Dec 2): the world name leads to world home,
// and phones get a bottom bar with the main areas plus More instead of a sideways tab strip.

test("laptop: world name links to the world overview; phone: one title whose menu lists the worlds", async ({ page, isMobile }) => {
  await page.goto("/dev/m1/prep");
  const home = page.getByRole("banner").getByRole("link", { name: "The Shattered Coast" });
  // Choice 8: on phones the campaign is the one title, and the world moves into its menu.
  await expect(page.getByLabel("Campaign").locator('optgroup[label="Worlds"] option')).toContainText(["The Shattered Coast (overview)"]);
  if (isMobile) return expect(home).toBeHidden();
  await expect(home).toHaveAttribute("href", /^\/w\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("combobox", { name: "Switch world" })).toBeAttached();
});

test("phone shows Home, Prep, Run, Wiki and More at the bottom; laptop keeps the grouped rail (sidebar B)", async ({ page, isMobile }) => {
  await page.goto("/dev/m1/prep");
  const bar = page.getByRole("navigation", { name: "Areas" }).filter({ has: page.getByRole("button", { name: "More" }) });
  if (!isMobile) {
    await expect(bar).toBeHidden();
    const rail = page.getByRole("navigation", { name: "Areas" });
    await expect(rail.getByRole("link", { name: "Workshop" })).toBeVisible();
    await expect(rail.getByText("Campaign", { exact: true })).toBeVisible();
    await expect(rail.getByText("World", { exact: true })).toBeVisible();
    await expect(rail.getByText("Tools")).toBeVisible();
    return;
  }
  await expect(bar).toBeVisible();
  await expect(bar.getByRole("link")).toHaveText(["Home", "Prep", "Run", "Wiki"]);
  await expect(bar.getByRole("link", { name: "Prep" })).toHaveAttribute("aria-current", "page");
  const box = await bar.boundingBox();
  // The bar floats 10px above the bottom edge and 12px in from the sides (Cadence shell, Dec 11).
  expect(page.viewportSize()!.height - Math.round(box!.y + box!.height)).toBe(10);
  expect(Math.round(box!.x)).toBe(12);
  await bar.getByRole("button", { name: "More" }).click();
  const sheet = page.getByRole("dialog", { name: "More areas" });
  await expect(sheet.getByRole("link")).toHaveText(["After", "Story", "Workshop", "Maps", "Assets", "Inbox", "Players", "Settings", /World overview/]);
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toBeHidden();
});

// Note #201 (Dec 4): Back and Up sit side by side in the top bar, Back first.
test("Back and Up sit next to each other at the top left", async ({ page }) => {
  await page.goto("/dev/m1/zero");
  await page.goto("/dev/m1/entity");
  const bar = page.getByRole("banner");
  const back = bar.getByRole("button", { name: "Back to previous screen" });
  const up = bar.getByRole("navigation", { name: "Up a level" }).getByRole("link", { name: "Up to NPCs" });
  await expect(back).toBeVisible();
  await expect(up).toBeVisible();
  const [b, u] = [await back.boundingBox(), await up.boundingBox()];
  expect(u!.x - (b!.x + b!.width)).toBeLessThan(16);
  expect(Math.abs(u!.y - b!.y)).toBeLessThan(8);
});

test("laptop: the left rail collapses to icons and stays that way after a reload (#248)", async ({ page }, info) => {
  test.skip(info.project.name !== "laptop", "the rail is laptop-only");
  await page.goto("/dev/ui");
  await page.evaluate(() => localStorage.removeItem("dmtool:rail"));
  await page.reload();
  const rail = page.getByRole("navigation", { name: "Areas" });
  await page.getByRole("button", { name: "Collapse menu to icons" }).click();
  await expect.poll(async () => (await rail.boundingBox())!.width).toBeLessThan(80);
  await page.reload();
  await expect.poll(async () => (await rail.boundingBox())!.width).toBeLessThan(80);
  await page.getByRole("button", { name: "Show menu labels" }).click();
  await expect.poll(async () => (await rail.boundingBox())!.width).toBeGreaterThan(150);
});
