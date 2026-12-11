import { expect, test, type Page } from "@playwright/test";

/**
 * Carter's notes #516, #473, #465 and #409 (Dec 9) against the local app. With AI_STANDIN=1 (the
 * Anthropic stand-in running, see ai-help.spec.ts) it also checks the wiki fill. SHOTS=<folder>
 * saves light and dark screenshots.
 */
test.describe.configure({ mode: "serial" });
test.setTimeout(120_000);

async function sample(page: Page) {
  await page.goto("/worlds");
  await expect(page.getByRole("button", { name: /(Load|Reset) sample world/ })).toBeVisible();
  if (await page.getByRole("button", { name: "Load sample world" }).isVisible()) {
    await page.getByRole("button", { name: "Load sample world" }).click();
    await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}/);
  }
}

async function shot(page: Page, name: string) {
  const dir = process.env.SHOTS;
  if (!dir) return;
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: `${dir}/${name}-${test.info().project.name}-${scheme}.png` });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test("#465: Where the party starts has no hint under it", async ({ page }) => {
  await sample(page);
  await page.goto("/sample/s/4");
  await page.locator("summary[aria-label=\"More\"]").click();
  await page.getByRole("menuitem", { name: "Session details" }).click();
  const dlg = page.getByRole("dialog", { name: "Session details" });
  await expect(dlg.getByText("Where the party starts")).toBeVisible();
  await expect(dlg.getByText(/Where they are when play begins/)).toHaveCount(0);
  await shot(page, "465-session-details");
});

test("#409: Add it and open session prep opens session 1, not the next session", async ({ page }) => {
  await sample(page);
  await page.goto("/sample/s/1");
  const one = new URL(page.url()).pathname;
  await page.goto("/sample/c/start");
  await expect(page.getByRole("heading", { name: "Start the campaign" })).toBeVisible();
  const toSolo = page.getByRole("button", { name: "Switch to just me" });
  const wasTable = await toSolo.isVisible();
  if (wasTable) await toSolo.click();
  const start = page.locator("#start-situation");
  await expect(start).toBeVisible();
  await start.fill(`The lamp is out and a ship is on the rocks (${test.info().project.name})`);
  await page.getByRole("button", { name: /Add it and open session prep|Make session 1 and prep it/ }).click();
  await expect(page).toHaveURL(new RegExp(`${one}(\\?|#|$)`));
  if (wasTable) {
    await page.goto("/sample/c/start");
    await page.getByRole("button", { name: "Switch to with my players" }).click();
  }
});

test("#473 and #516: model links survive a reset; the request page has no brief and fills from the wiki", async ({ page }) => {
  await sample(page);
  await page.goto("/sample/model/seraphine-vold");
  await expect(page).toHaveURL(/\/assets\/models\/(new\?entity=[0-9a-f-]{36}|[0-9a-f-]{36})/);
  await expect(page.getByText("Seraphine Vold").first()).toBeVisible();
  // Review #553: "Tiefling" alone brings the usual look to the generator.
  await expect(page.getByTestId("known-looks")).toContainText(/Tiefling \(red skin.*horns.*tail/);
  await page.getByTestId("known-looks").scrollIntoViewIfNeeded();
  await shot(page, "553-seraphine-looks");

  await page.goto("/sample/model/sister-ilse-thorne");
  await expect(page).toHaveURL(/\/assets\/models\/new\?entity=/);
  await expect(page.getByRole("heading", { name: "3D model request" })).toBeVisible();
  await expect(page.getByText("The brief", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/What Claude reads in Blender|Show the brief/)).toHaveCount(0);
  if (process.env.AI_STANDIN) {
    await expect(page.getByTestId("wiki-fill")).toHaveText(/Filled 5 details from the wiki/);
    await page.getByRole("button", { name: /The character/ }).click();
    await expect(page.getByLabel("Face")).toHaveValue("Pale, tired eyes; lips moving in prayer");
    await expect(page.getByLabel("Must be right")).toHaveValue("The oily rag in her hands");
    // Review #528/#529: Lanternrock's walls and wind describe the place, not Ilse.
    const sent = JSON.stringify((await (await page.request.get("http://127.0.0.1:54420/_log")).json()).log.at(-1).prompt);
    expect(sent).not.toContain("Oil-black walls");
    // Review #552: her own page now describes her, so the AI has her look to fill from.
    expect(sent).toContain("Iron-grey hair cut short");
    expect(sent).toContain("brass hand-lantern");
    await page.getByRole("button", { name: /Light and effects/ }).click();
    await expect(page.getByLabel("Light and effects")).toHaveValue("");
  }
  await shot(page, "516-request");
});
