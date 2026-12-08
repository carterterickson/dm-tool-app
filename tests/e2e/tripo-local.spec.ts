import { expect, test, type Page } from "@playwright/test";

/**
 * The DM-only Generate with Tripo button, end to end, against the no-sign-in local app and the
 * Tripo stand-in (tests/e2e/fixtures/tripo-standin.mjs on port 54410):
 *   node tests/e2e/fixtures/tripo-standin.mjs &
 *   TRIPO_SECRET=… TRIPO_MCP_URL=http://127.0.0.1:54410/mcp TRIPO_OAUTH_BASE=http://127.0.0.1:54410 pnpm local
 *   LOCAL_E2E=1 SAMPLE_WORLD=<sample world id> … playwright test tripo-local
 */
const world = process.env.SAMPLE_WORLD;
test.skip(!process.env.LOCAL_E2E || !world, "needs the local app with the Tripo stand-in (LOCAL_E2E, SAMPLE_WORLD)");
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const models = `/w/${world}/assets/models`;

async function newRequest(page: Page, entry: string) {
  await page.goto(models);
  const picker = page.getByLabel("Ask for a 3D model of");
  const value = await picker.locator("option", { hasText: entry }).first().getAttribute("value");
  await picker.selectOption(value!);
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByRole("button", { name: "Screen", exact: true }).click();
  await page.getByLabel("In one line").fill(`${entry}, ready for the table`);
  await page.getByRole("button", { name: "Add to the build list" }).click();
  await expect(page).toHaveURL(/\/assets\/models\/[0-9a-f-]{36}$/);
}

test("connect, generate from the portrait, log it, try again and pick", async ({ page }) => {
  await page.goto(models);
  // Start signed out of Tripo, so this checks Disconnect too.
  const out = page.getByRole("button", { name: "Disconnect" });
  await expect(out.or(page.getByRole("link", { name: "Connect Tripo" }))).toBeVisible();
  if (await out.isVisible()) {
    await out.click();
    await expect(page.getByRole("link", { name: "Connect Tripo" })).toBeVisible();
  }
  await page.getByRole("link", { name: "Connect Tripo" }).click();
  await expect(page.getByRole("status")).toContainText("Tripo is connected");

  await newRequest(page, "Captain Orrin Galt");
  await page.getByRole("button", { name: "Generate with Tripo" }).click();
  const dialog = page.getByRole("dialog", { name: "Generate with Tripo" });
  await expect(dialog.getByText("Good")).toBeVisible();
  await expect(dialog.getByText("from the entry’s portrait")).toBeVisible();
  await dialog.getByText("See or edit the prompt").click();
  await expect(dialog.getByLabel("What Tripo is told")).toHaveValue(/^A full-body 3D character/);
  await dialog.getByRole("button", { name: "Generate · 45 credits" }).click();

  const history = page.getByRole("region", { name: "Tripo history" });
  await expect(history).toContainText("from the portrait");
  await expect(history).toContainText(/task task-\d+/);
  await expect(history.getByText("Done", { exact: true })).toBeVisible({ timeout: 40_000 });
  await expect(history.getByText("In use")).toBeVisible();
  await expect(history).toContainText("45 credits");
  await expect(page.locator("model-viewer")).toBeVisible();
  // Tripo's files are meshopt-compressed: the viewer must actually load the model, not just show a box.
  await expect.poll(() => page.locator("model-viewer").first().evaluate((el) => (el as HTMLElement & { loaded: boolean }).loaded), { timeout: 20_000 }).toBe(true);

  // A second try waits beside the first until the DM picks it.
  await page.getByText("Try again with Tripo, replace the model, or copy the brief").click();
  await page.getByRole("button", { name: "Generate again with Tripo" }).click();
  await dialog.getByText("Draft").click();
  await dialog.getByRole("button", { name: "Generate · 25 credits" }).click();
  await expect(history.getByRole("button", { name: "Use this one" })).toBeVisible({ timeout: 40_000 });
  await history.getByRole("button", { name: "Use this one" }).click();
  await expect(history.getByRole("listitem").first().getByText("In use")).toBeVisible();
});

test("a refused prompt is logged as failed with no charge", async ({ page }) => {
  await newRequest(page, "Mara Vey");
  await page.getByRole("button", { name: "Generate with Tripo" }).click();
  const dialog = page.getByRole("dialog", { name: "Generate with Tripo" });
  await dialog.getByText("See or edit the prompt").click();
  await dialog.getByLabel("Use words instead of the portrait").check();
  await dialog.getByLabel("What Tripo is told").fill("FAILME a statue");
  await dialog.getByRole("button", { name: /^Generate · / }).click();
  await expect(dialog.getByRole("alert")).toContainText("Content moderation");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  const history = page.getByRole("region", { name: "Tripo history" });
  await expect(history).toContainText("Failed");
  await expect(history).toContainText("0 credits");

  // A strict 400 from Tripo shows which step and Tripo's own reason, not just a status code.
  await page.getByRole("button", { name: /Generate (again )?with Tripo/ }).first().click();
  const told = dialog.getByLabel("What Tripo is told");
  if (!(await told.isVisible())) await dialog.getByText("See or edit the prompt").click();
  await told.fill("BAD400 a statue");
  await dialog.getByRole("button", { name: /^Generate · / }).click();
  await expect(dialog.getByRole("alert")).toContainText("the model from the words (400): Invalid params: face_limit must be at most 20000");
  await dialog.getByRole("button", { name: "Cancel" }).click();
});

test("tick several on the build list, each with its own quality", async ({ page }) => {
  await newRequest(page, "Ilse");
  await page.goto(models);
  const row = page.getByRole("listitem").filter({ hasText: "Ilse" });
  await row.getByRole("checkbox").check();
  await row.getByLabel(/Quality for/).selectOption("best");
  const mara = page.getByRole("listitem").filter({ hasText: "Mara Vey" });
  await expect(mara).toContainText("Last try failed: Tripo turned down the model from the words (400)");
  await mara.getByRole("checkbox").check();
  await expect(page.getByRole("button", { name: "Generate 2 with Tripo · 115" })).toBeVisible();
  await page.getByRole("button", { name: "Generate 2 with Tripo · 115" }).click();
  await expect(page.getByRole("button", { name: /Generate 2 with Tripo/ })).toHaveCount(0);
  // Sent tries leave the build list for In progress, with no tick box.
  const progress = page.getByRole("region", { name: /In progress/ });
  await expect(progress.getByRole("listitem")).toHaveCount(2);
  await expect(progress.getByRole("checkbox")).toHaveCount(0);
  await expect(progress.getByText(/Waiting its turn|Queued at Tripo|Tripo is building/).first()).toBeVisible();
  await expect(page.getByRole("region", { name: /Build list/ }).getByRole("listitem").filter({ hasText: "Ilse" })).toHaveCount(0);
  // Each try comes back on its own and In progress empties: nothing stays on "Waiting its turn".
  await expect(progress).toHaveCount(0, { timeout: 60_000 });

  await page.goto(`${models}/tripo`);
  await expect(page.getByRole("heading", { name: "Tripo log" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(6);
  await expect(page.getByText("Captain Orrin Galt").first()).toBeVisible();
});

test("two sends that both fail leave nothing stuck on Waiting its turn", async ({ page, request }) => {
  await newRequest(page, "Ilse");
  await newRequest(page, "Mara Vey");
  await request.get("http://127.0.0.1:54410/_fail?on=1");
  try {
    await page.goto(models);
    const build = page.getByRole("region", { name: /Build list/ });
    for (const name of ["Ilse", "Mara Vey"]) await build.getByRole("listitem").filter({ hasText: name }).first().getByRole("checkbox").check();
    await page.getByRole("button", { name: /Generate 2 with Tripo/ }).click();
    await expect(build.getByText("Last try failed: Stand-in refuses every model right now.")).toHaveCount(2, { timeout: 30_000 });
    await expect(page.getByRole("region", { name: /In progress/ })).toHaveCount(0);
  } finally {
    await request.get("http://127.0.0.1:54410/_fail?on=0");
  }
});

test("review #342: add reference pictures, and type spaces in the colour box", async ({ page }) => {
  await page.goto(models);
  const picker = page.getByLabel("Ask for a 3D model of");
  const value = await picker.locator("option", { hasText: "Captain Orrin Galt" }).first().getAttribute("value");
  await picker.selectOption(value!);
  await page.getByRole("button", { name: "Start" }).click();

  await page.getByRole("button", { name: /Reference pictures/ }).click();
  await page.getByLabel("Add pictures").setInputFiles(["src/features/sample/art/item-compass.webp", "src/features/sample/art/npc-orrin.webp"]);
  await expect(page.getByRole("img", { name: "Reference 2" })).toBeVisible();
  await page.getByRole("button", { name: "Remove reference 1" }).click();
  await expect(page.getByRole("img", { name: "Reference 2" })).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Reference 1" })).toBeVisible();

  await page.getByRole("button", { name: /^Colours/ }).click();
  await page.getByRole("button", { name: "+ Add a colour" }).click();
  const where = page.getByLabel("Where colour 1 goes");
  await where.pressSequentially("salt stained coat");
  await expect(where).toHaveValue("salt stained coat");
});
