import { expect, test, type Page } from "@playwright/test";

/**
 * Carter's notes on cards #501 and #502:
 * - typing a new width redrew the map every keystroke (backspacing 30 cut it to 4 first);
 * - the reveal Box should snap to whole squares or hexes;
 * - holding Space and dragging should pan;
 * - switching the Sunken Chapel to hexes drew hexes over squares (the squares were in the picture).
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

const viewBox = (page: Page) =>
  page.getByRole("application", { name: "Battle map" }).evaluate((el) => el.getAttribute("viewBox")!.split(" ").map(Number));
const fogShapes = (page: Page) => page.locator("#bm-fog polygon").count();

async function chapel(page: Page) {
  await sampleWorld(page);
  await page.goto("/sample/map/sunken-chapel-nave");
  await expect(page.getByRole("application", { name: "Battle map" })).toBeVisible();
}

async function pickBox(page: Page) {
  if (await page.getByRole("toolbar", { name: "Map tools" }).isVisible()) await page.getByRole("button", { name: "Box", exact: true }).click();
  else await page.getByLabel("Tool", { exact: true }).selectOption("reveal-rect");
  // Phone: Map setup sits below the map; bring the map back into view.
  await page.getByRole("application", { name: "Battle map" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
}

/** Starts on squares (a failed run may have left hexes). */
async function squares(page: Page) {
  if (!(await page.getByLabel("Grid type").isVisible())) await page.getByText("Map setup").click();
  if ((await page.getByLabel("Grid type").inputValue()) !== "square") {
    await page.getByLabel("Grid type").selectOption("square");
    await page.waitForTimeout(1000);
  }
}

/** Map pixel → screen point, through the SVG's own transform. */
const screenAt = (page: Page, x: number, y: number) =>
  page.getByRole("application", { name: "Battle map" }).evaluate(
    (el, p) => {
      const m = (el as SVGSVGElement).getScreenCTM()!;
      const s = new DOMPoint(p.x, p.y).matrixTransform(m);
      return { x: s.x, y: s.y };
    },
    { x, y },
  );

test("the reveal box snaps to squares, then to hexes, and hexes replace the squares", async ({ page }) => {
  await chapel(page);
  await squares(page);
  await pickBox(page);
  const before = await fogShapes(page);

  // Squares (70 px): drag from inside square (3,4) to inside square (6,7).
  const a = await screenAt(page, 3 * 70 + 20, 4 * 70 + 30);
  const b = await screenAt(page, 6 * 70 + 40, 7 * 70 + 10);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  const draft = await page.locator('[data-box="draft"]').getAttribute("points");
  expect(draft).toBe("210,280 490,280 490,560 210,560");
  await page.mouse.up();
  await expect.poll(() => fogShapes(page)).toBe(before + 1);
  await page.screenshot({ path: `test-results/snap-squares-${test.info().project.name}.png` });

  // Switch to hexes: hex lines only, no square pattern, and the box is a block of hexes.
  await page.getByLabel("Grid type").selectOption("hex");
  await expect(page.locator('[data-grid="hex"]')).toHaveCount(1);
  await expect(page.locator('rect[fill="url(#bm-grid)"]')).toHaveCount(0);
  await page.waitForTimeout(1000); // the saved grid reloads the map
  await pickBox(page);
  const c = await screenAt(page, 400, 300);
  const d = await screenAt(page, 600, 480);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(d.x, d.y, { steps: 5 });
  const hexDraft = (await page.locator('[data-box="draft"]').getAttribute("points"))!.split(" ");
  expect(hexDraft.length).toBeGreaterThan(12);
  await page.screenshot({ path: `test-results/snap-hexes-${test.info().project.name}.png` });
  await page.mouse.up();
  await expect.poll(() => fogShapes(page)).toBe(before + 2);

  // Put squares back for the other tests.
  await page.getByLabel("Grid type").selectOption("square");
});

test("hold Space and drag pans with the Box tool, without revealing", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "Phones have no Space key; they pan with two fingers.");
  await chapel(page);
  await squares(page);
  await pickBox(page);
  // Zoom in so there is room to pan.
  const map = page.getByRole("application", { name: "Battle map" });
  const box = (await map.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(200);
  const before = await viewBox(page);
  const shapes = await fogShapes(page);
  const scrolled = await page.evaluate(() => window.scrollY);

  // Focus is on the Box button just clicked: Space must not press it again.
  await page.keyboard.down("Space");
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 150, box.y + box.height / 2 - 80, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up("Space");

  const after = await viewBox(page);
  expect(after[0]).toBeGreaterThan(before[0]);
  expect(after[1]).toBeGreaterThan(before[1]);
  expect(await fogShapes(page)).toBe(shapes);
  await expect(page.getByRole("button", { name: "Box", exact: true })).toHaveAttribute("aria-pressed", "true");
  // Space must not scroll the page.
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);

  // Without Space the same drag reveals again.
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 200, box.y + 180, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => fogShapes(page)).toBe(shapes + 1);
});

test("map maker size applies on Enter or leaving the box, not every keystroke", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "The map maker is a laptop tool.");
  const world = await sampleWorld(page);
  await page.goto(`${world}/maps/build?t=crypt`);
  const cols = page.getByLabel("Columns");
  const start = Number(await cols.inputValue());
  const canvasWidth = () => page.locator("canvas").first().evaluate((el) => (el as HTMLCanvasElement).width);
  const w0 = await canvasWidth();

  // Carter's keystrokes: backspace everything, then type 40. Nothing redraws while typing.
  await cols.click();
  await cols.press("End");
  for (let i = 0; i < String(start).length; i++) await cols.press("Backspace");
  await page.waitForTimeout(300);
  expect(await canvasWidth()).toBe(w0);
  await expect(page.getByText(`Size: ${start} ×`)).toBeVisible();
  await cols.pressSequentially("4");
  await page.waitForTimeout(300);
  expect(await canvasWidth()).toBe(w0);
  await cols.pressSequentially("0");
  await cols.press("Enter");
  await expect(page.getByText("Size: 40 ×")).toBeVisible();
  expect(await canvasWidth()).toBeGreaterThan(w0);

  // Emptying the box and leaving it keeps the size.
  await cols.fill("");
  await cols.press("Tab");
  await expect(cols).toHaveValue("40");
  // Too small clamps to 4; Undo brings back the 40.
  await cols.fill("1");
  await cols.press("Enter");
  await expect(cols).toHaveValue("4");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(cols).toHaveValue("40");
});
