import { expect, test, type Page } from "@playwright/test";

/**
 * Generate with Rapid Assets (Carter's pick, Dec 8: the main button; Tripo under More), end to end
 * against the local app and the stand-in (Rapid Assets under /ra). Start the app as for
 * tripo-local.spec.ts, plus RAPID_BASE=http://127.0.0.1:54410/ra.
 */
const world = process.env.SAMPLE_WORLD;
test.skip(!process.env.LOCAL_E2E || !world, "needs the local app with the stand-in (LOCAL_E2E, SAMPLE_WORLD)");
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

const models = `/w/${world}/assets/models`;
const standin = "http://127.0.0.1:54410";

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

type Logged = { name: string; args: Record<string, unknown> };
const log = async (page: Page) => (await (await page.request.get(`${standin}/_log`)).json()).log as Logged[];

test("connect Rapid Assets, build from the picture and the words together, Tripo under More", async ({ page }) => {
  await newRequest(page, "Captain Orrin Galt");
  const build = page.getByRole("region", { name: "Build it" });
  const connect = build.getByRole("link", { name: "Connect Rapid Assets" });
  await expect(connect.or(build.getByRole("button", { name: /Generate (again )?with Rapid Assets/ }))).toBeVisible();
  if (await connect.isVisible()) {
    await connect.click();
    await expect(page.getByRole("status")).toContainText("Rapid Assets is connected");
  }
  // Tripo is still there, one click away.
  const more = build.locator("summary", { hasText: /^More$/ });
  await more.click();
  await expect(build.getByRole("button", { name: /Generate (again )?with Tripo/ }).or(build.getByRole("link", { name: "Connect Tripo" }))).toBeVisible();
  await more.click();

  await build.getByRole("button", { name: "Paint from the brief" }).click();
  await expect(build.getByRole("img", { name: "Concept picture painted from the brief" })).toBeVisible({ timeout: 30_000 });

  await build.getByRole("button", { name: "Generate with Rapid Assets" }).click();
  const dialog = page.getByRole("dialog", { name: "Generate with Rapid Assets" });
  await expect(dialog.getByRole("radio", { name: "Picture + words" })).toBeChecked();
  await expect(dialog.getByText("Rapid Assets gets this picture, the concept picture, and the words below together.")).toBeVisible();
  // High needs the picture: with words only it can't be picked.
  await dialog.getByText("Words only", { exact: true }).click();
  await expect(dialog.getByRole("radio", { name: /High/ })).toBeDisabled();
  await dialog.getByText("Picture + words", { exact: true }).click();
  await dialog.getByText("High", { exact: true }).click();
  await expect(dialog.getByLabel("What Rapid Assets is told")).toHaveValue(/^A full-body 3D character/);
  const before = (await log(page)).length;
  await dialog.getByRole("button", { name: "Generate · about 65 credits" }).click();

  const history = page.getByRole("region", { name: "Model history" });
  await expect(history).toContainText("Rapid Assets High");
  await expect(history).toContainText(/task 3d_\d+/);
  const sent = (await log(page)).slice(before);
  const gen = sent.find((l) => l.name === "generate_3d_model")!;
  expect(sent.map((l) => l.name)).toEqual(expect.arrayContaining(["upload_image", "generate_3d_model"]));
  expect(gen.args.prompt).toMatch(/^A full-body 3D character/);
  expect(gen.args.image_url).toMatch(/\/ra\/uploads\/concept-/);
  expect(gen.args).toMatchObject({ quality: "high", asset_type: "character", project_name: "DM Tool" });

  await expect(history.getByText("Done", { exact: true })).toBeVisible({ timeout: 40_000 });
  await expect(history.getByText("In use")).toBeVisible();
  await expect(history).toContainText("35 credits");
  await expect.poll(() => page.locator("model-viewer").first().evaluate((el) => (el as HTMLElement & { loaded: boolean }).loaded), { timeout: 20_000 }).toBe(true);

  await page.goto(`${models}/tripo`);
  await expect(page.getByRole("heading", { name: "3D model log" })).toBeVisible();
  await expect(page.getByRole("main").getByText(/Rapid Assets High/).first()).toBeVisible();
});

test("words only on a request with no picture: Standard, and a refused send costs nothing", async ({ page, request }) => {
  await newRequest(page, "Wren");
  await page.getByRole("button", { name: "Generate with Rapid Assets" }).click();
  const dialog = page.getByRole("dialog", { name: "Generate with Rapid Assets" });
  await expect(dialog.getByText("Rapid Assets builds it from the words below. For a closer match, paint a concept picture first.")).toBeVisible();
  await expect(dialog.getByRole("radio", { name: /High/ })).toBeDisabled();
  await request.get(`${standin}/_fail?on=1`);
  try {
    await dialog.getByRole("button", { name: "Generate · about 35 credits" }).click();
    await expect(dialog.getByRole("alert")).toContainText("Stand-in refuses every model right now.");
  } finally {
    await request.get(`${standin}/_fail?on=0`);
  }
  await dialog.getByRole("button", { name: "Cancel" }).click();
  const history = page.getByRole("region", { name: "Model history" });
  await expect(history).toContainText("Failed");
  await expect(history).toContainText("0 credits");
});
