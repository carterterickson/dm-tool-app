import { expect, test, type Page } from "@playwright/test";

/** Carter's notes on cards #499 and #437: no tabs, Add at the top right, a person's pictures together, 3D models reachable. */
async function sampleWorld(page: Page) {
  await page.goto("/worlds");
  await expect(page.getByRole("button", { name: /(Load|Reset) sample world/ })).toBeVisible();
  const sample = page.getByRole("link", { name: /Sample: The Saltmarch/ }).first();
  if (await sample.count()) await sample.click();
  else await page.getByRole("button", { name: "Load sample world" }).click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}/);
  return page.url().match(/\/w\/[0-9a-f-]{36}/)![0];
}

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test("assets sort by what they show; Seraphine's pictures stack; 3D models is reachable", async ({ page }) => {
  const world = await sampleWorld(page);
  await page.goto(`${world}/assets`);
  await expect(page.getByRole("heading", { name: "Assets", level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Assets sections" })).toHaveCount(0);

  const list = page.getByLabel("Asset list");
  const people = list.getByRole("region", { name: "People" });
  await expect(people).toBeVisible();
  await expect(list.getByRole("region", { name: "Portraits and tokens" })).toHaveCount(0);
  const models = list.getByRole("region", { name: "3D models" });
  await models.scrollIntoViewIfNeeded();
  await expect(models.getByRole("link", { name: /Open the 3D build list/ })).toBeVisible();

  // A second picture named after Seraphine stacks with her sample portrait.
  if (!(await people.getByRole("button", { name: /^Seraphine Vold: \d+ pictures/ }).count())) {
    await page.getByRole("button", { name: "+ Add files" }).click();
    await page.getByLabel("Choose files").setInputFiles({ name: "Seraphine Vold (Rapid Assets).png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("button", { name: /^Import 1/ }).click();
    await expect(page.getByLabel("Add assets")).toContainText("Imported", { timeout: 30_000 });
  }
  const stack = people.getByRole("button", { name: /^Seraphine Vold: \d+ pictures/ });
  await expect(stack).toBeVisible();
  await stack.click();
  await expect(people.getByRole("button", { name: /Stack Seraphine Vold again/ })).toBeVisible();
  await expect(people.getByText("Seraphine Vold (Rapid Assets)")).toBeVisible();

  // The sidebar has the old tab pages.
  await page.goto(`${world}/assets/models`);
  await expect(page.getByRole("heading", { name: "3D models", level: 1 })).toBeVisible();
});
