import { expect, test, type Page } from "@playwright/test";

/**
 * Carter's notes on card #433: scrolling on a saved map also scrolled the page, and after Edit design
 * (wider, squares) and Save changes the map stayed zoomed in on one corner and went back to hexes.
 */
async function sampleWorld(page: Page) {
  await page.goto("/worlds");
  await expect(page.getByRole("button", { name: /(Load|Reset) sample world/ })).toBeVisible();
  const sample = page.getByRole("link", { name: /Sample: The Saltmarch/ }).first();
  if (await sample.count()) await sample.click();
  else await page.getByRole("button", { name: "Load sample world" }).click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}/);
  return page.url().match(/\/w\/[0-9a-f-]{36}/)![0];
}

const viewWidth = (page: Page) =>
  page.getByRole("application", { name: "Battle map" }).evaluate((el) => Number(el.getAttribute("viewBox")!.split(" ")[2]));

test("a built map: wheel zooms only the map; Edit design to wider squares sticks", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "The map maker and wheel zoom are laptop tools.");
  const world = await sampleWorld(page);
  await page.goto(`${world}/maps/build?t=crypt`);
  await page.getByRole("button", { name: "Save map" }).click();
  await expect(page).toHaveURL(/\/maps\/[0-9a-f-]{36}$/, { timeout: 60_000 });
  const mapUrl = page.url();

  // The wheel zooms the map; the page stays where it is.
  const map = page.getByRole("application", { name: "Battle map" });
  const before = await viewWidth(page);
  const box = (await map.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -300);
  await expect.poll(() => viewWidth(page)).toBeLessThan(before);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  // Wider, on squares.
  await page.getByRole("link", { name: "Edit design" }).click();
  await expect(page).toHaveURL(/build\?map=/);
  const cols = page.getByRole("spinbutton").first();
  await cols.fill("40");
  await cols.press("Tab");
  await page.getByRole("button", { name: "Squares" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(mapUrl, { timeout: 60_000 });

  // The whole new picture shows (40 columns), on squares, and stays that way after the page saves and reloads.
  const width = () => page.locator('svg[aria-label="Battle map"] image').first().evaluate((el) => Number(el.getAttribute("width")));
  await expect.poll(async () => (await viewWidth(page)) - (await width())).toBe(0);
  await page.waitForTimeout(1500);
  await page.reload();
  expect(await width()).toBe(5600); // 40 squares of 140 px
  await page.getByText("Map setup").click();
  await expect(page.getByLabel("Grid type")).toHaveValue("square");
  await expect.poll(async () => (await viewWidth(page)) - (await width())).toBe(0);
});
