import { expect, test, type Page } from "@playwright/test";

/**
 * Pictures from Rapid Assets (Carter, Dec 9): bring one in from rapidassets.ai with one click, ask
 * for a picture, make it from the build list, and switch between an entry's pictures. Against the
 * local app and the stand-in (Rapid Assets under /ra); start both as for rapid-local.spec.ts.
 */
const world = process.env.SAMPLE_WORLD;
test.skip(!process.env.LOCAL_E2E || !world, "needs the local app with the stand-in (LOCAL_E2E, SAMPLE_WORLD)");
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const models = `/w/${world}/assets/models`;
const standin = "http://127.0.0.1:54410";
type Logged = { name: string; args: Record<string, unknown> };
const log = async (page: Page) => (await (await page.request.get(`${standin}/_log`)).json()).log as Logged[];

async function entryId(page: Page, name: string) {
  await page.goto(models);
  return (await page.getByLabel("Ask for a 3D model of").locator("option", { hasText: name }).first().getAttribute("value"))!;
}

async function openPictures(page: Page) {
  await page.getByRole("button", { name: /^Pictures/ }).click();
  return page.getByRole("dialog", { name: /^Pictures of/ });
}

test("bring a Rapid Assets picture onto an entry with one click", async ({ page }) => {
  const id = await entryId(page, "Ilse");
  await page.goto(`/w/${world}/lore/${id}`);
  let dialog = await openPictures(page);
  const connect = dialog.getByRole("link", { name: "Connect Rapid Assets" });
  await expect(connect.or(dialog.getByRole("button", { name: "Show my Rapid Assets pictures" }))).toBeVisible();
  if (await connect.isVisible()) {
    await connect.click();
    await expect(page.getByText("Rapid Assets is connected")).toBeVisible();
    dialog = await openPictures(page);
  }
  await dialog.getByRole("button", { name: "Show my Rapid Assets pictures" }).click();
  await expect(dialog.getByRole("img", { name: "Seraphine Vold, full-body action pose" })).toBeVisible();
  await dialog.getByRole("button", { name: "Use for this entry" }).first().click();
  // Ilse only had sample art, so the picture becomes hers.
  await expect(dialog.getByRole("status")).toContainText("It’s the entry’s picture now.");
  await expect(dialog.getByRole("region", { name: "This entry's pictures" }).getByText("In use")).toBeVisible();
  await expect(dialog.getByRole("region", { name: "Picture log" })).toContainText("brought in from Rapid Assets");
  // Rapid sends a ~20 MB PNG; the app keeps a shrunk WebP (Carter's first import failed on size).
  const src = await dialog.getByRole("region", { name: "This entry's pictures" }).getByRole("img").first().getAttribute("src");
  const kept = await page.request.get(new URL(src!, page.url()).toString());
  expect(kept.headers()["content-type"]).toContain("image/webp");
  expect((await kept.body()).length).toBeLessThan(10 * 1024 ** 2);
});

test("a new AI picture asks to be cropped: drag it, confirm, and it stays that way (card #423)", async ({ page }) => {
  const id = await entryId(page, "Ilse");
  await page.goto(`/w/${world}/lore/${id}`);
  // Ilse's picture came in from Rapid Assets and was never framed, so the crop panel pops up.
  const panel = page.getByRole("dialog", { name: "Crop the banner picture" });
  await expect(panel).toBeVisible();
  const picture = panel.getByRole("slider", { name: "Picture position in the banner" });
  await expect(picture).toHaveAttribute("aria-valuenow", "25");
  await expect(panel.getByText(/^Cut off · \d+%$/)).toHaveCount(2);
  if (test.info().project.name === "laptop") await expect(panel.getByText("Name card covers this")).toBeVisible();

  // Show the very bottom, then drag the picture down a little, which brings back some of its top.
  await picture.focus();
  await page.keyboard.press("End");
  await expect(picture).toHaveAttribute("aria-valuenow", "100");
  const box = (await picture.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 40, { steps: 5 });
  await page.mouse.up();
  const chosen = Number(await picture.getAttribute("aria-valuenow"));
  expect(chosen).toBeGreaterThan(50);
  expect(chosen).toBeLessThan(100);
  await page.screenshot({ path: `test-results/crop-panel-${test.info().project.name}.png` });
  await panel.getByRole("button", { name: "Confirm" }).click();
  await expect(panel).toHaveCount(0);

  const banner = page.getByRole("img", { name: /^Portrait of .*Ilse/ });
  const placed = async () => Number((await banner.evaluate((i) => getComputedStyle(i).objectPosition)).split(" ")[1].replace("%", ""));
  await expect.poll(placed).toBeCloseTo(chosen, 0);

  // It loads that way next time, and doesn't ask again.
  await page.reload();
  await expect.poll(placed).toBeCloseTo(chosen, 0);
  await page.waitForTimeout(1500);
  await expect(panel).toHaveCount(0);

  // Adjust crop reopens it where it was left; Cancel changes nothing.
  await page.getByRole("button", { name: "Adjust crop" }).click();
  await expect(picture).toHaveAttribute("aria-valuenow", String(Math.round(chosen)));
  await page.keyboard.press("Home");
  await panel.getByRole("button", { name: "Cancel" }).click();
  await expect(panel).toHaveCount(0);
  await expect.poll(placed).toBeCloseTo(chosen, 0);
});

test("ask for a picture, make it from the build list, and switch to it", async ({ page }) => {
  const id = await entryId(page, "Ilse");
  await page.goto(`/w/${world}/lore/${id}`);
  const dialog = await openPictures(page);
  await dialog.getByRole("link", { name: "Ask for a picture" }).click();
  await expect(page.getByRole("heading", { name: /^Picture of .*Ilse/ })).toBeVisible();
  await page.getByLabel("In one line").fill("Ilse mid-leap over a tide pool, harpoon raised");
  await page.getByRole("button", { name: "Add to the build list" }).click();
  await expect(page).toHaveURL(/\/assets\/models\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("complementary", { name: "The words" })).toContainText(/Fantasy character illustration: exactly one full-body figure in a dynamic action pose/);

  // From the build list, like the 3D models.
  await page.goto(models);
  await page.getByRole("checkbox", { name: /Make the picture of .*Ilse/ }).check();
  const before = (await log(page)).length;
  await page.getByRole("button", { name: "Generate 1 · about 5 credits" }).click();
  await expect(page.getByRole("button", { name: /^Generate 1/ })).toHaveCount(0);
  await expect.poll(async () => (await log(page)).slice(before).some((l) => l.name === "generate_image")).toBe(true);
  await expect(page.getByRole("region", { name: /In progress/ })).toHaveCount(0, { timeout: 40_000 });
  const sent = (await log(page)).slice(before).find((l) => l.name === "generate_image")!;
  expect(sent.args.prompt).toContain("Ilse mid-leap over a tide pool, harpoon raised");
  expect(sent.args).toMatchObject({ aspect_ratio: "3:4", asset_type: "character", project_name: "DM Tool" });

  // Ilse already had a picture, so the new one waits as an option.
  await expect(async () => {
    await page.goto(`/w/${world}/lore/${id}`);
    await expect(page.getByRole("button", { name: "Pictures · 1 more" })).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 45_000 });
  const d = await openPictures(page);
  await expect(d.getByRole("region", { name: "Picture log" }).getByText("Done", { exact: true }).first()).toBeVisible();
  await d.getByRole("button", { name: "Use this one" }).click();
  await expect(d.getByRole("button", { name: "Use this one" })).toHaveCount(1);

  await page.goto(`/w/${world}/assets/pictures`);
  await expect(page.getByRole("heading", { name: "AI pictures" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Picture log" }).getByRole("listitem")).toHaveCount(2);
});
