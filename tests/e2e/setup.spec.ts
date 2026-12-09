import { expect, test } from "@playwright/test";

test("campaign setup: save, skip, resume and create session zero", async ({ page }) => {
  await page.goto("/dev/m2/setup");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByText("0 of 7 steps done")).toBeVisible();

  // Pitch from an example.
  await page.getByRole("button", { name: /Smugglers in a drowning port city/ }).click();
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("heading", { name: "2. Truths" })).toBeVisible();
  await expect(page.getByText("1 of 7 steps done")).toBeVisible();

  // Truths: one box each, Enter adds the next, × removes one (note on #344).
  await page.getByLabel("Truth 1", { exact: true }).fill("The sea rises every year");
  await page.getByLabel("Truth 1", { exact: true }).press("Enter");
  await expect(page.getByLabel("Truth 2", { exact: true })).toBeFocused();
  await page.keyboard.type("The Tide Guild owns every dock");
  await page.getByRole("button", { name: "Add a truth" }).click();
  await page.getByLabel("Truth 3", { exact: true }).fill("A truth picked by mistake");
  await page.getByRole("button", { name: "Add a truth" }).click();
  await page.getByLabel("Truth 4", { exact: true }).fill("Magic is feared");
  await expect(page.getByText("Creates 4 entries")).toBeVisible();
  await page.getByRole("button", { name: "Remove truth 3" }).click();
  await expect(page.getByLabel("Truth 3", { exact: true })).toHaveValue("Magic is feared");
  await expect(page.getByText("Creates 3 entries")).toBeVisible();
  await page.getByRole("button", { name: "Save and continue" }).click();

  // Starting place.
  await page.getByLabel("Name", { exact: true }).fill("Duskport");
  await page.getByLabel("Three fantastic details, one per line").fill("Stilts\nBells\nTar");
  await page.getByLabel("Person 1 name").fill("Ysolde Varn");
  await page.getByLabel("Person 1 role").fill("Harbormaster");
  await page.getByLabel("Person 2 name").fill("Picked by mistake");
  await page.getByRole("button", { name: "Remove person 2" }).click();
  await expect(page.getByLabel("Person 2 name")).toHaveValue("");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("heading", { name: "4. Adventure sites" })).toBeVisible();

  // Skip sites; the draft survives a reload.
  await page.getByRole("button", { name: "Skip for now" }).click();
  await page.getByLabel("Threat 1 name").fill("The Tide Guild");
  await page.reload();
  await expect(page.getByText("4 of 7 steps done")).toBeVisible();
  await page.getByRole("navigation", { name: "Setup steps" }).getByRole("button", { name: /Threats/ }).click();
  await expect(page.getByLabel("Threat 1 name")).toHaveValue("The Tide Guild");
  await page.getByLabel("Threat 1 goal").fill("Own the last dry land");
  await page.getByRole("button", { name: "Add a threat" }).click();
  await page.getByLabel("Threat 2 name").fill("Extra threat");
  await page.getByRole("button", { name: "Remove threat 2" }).click();
  await expect(page.getByLabel("Threat 2 name")).toHaveCount(0);
  await page.getByRole("button", { name: "Save and continue" }).click();

  // Name it, near the end once the pitch is clear (note on #232). Random fills the box;
  // the AI button hides when there's no AI (this preview has none).
  await expect(page.getByRole("heading", { name: "6. Name it" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Suggest with AI/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Random name/ }).click();
  await expect(page.getByLabel("Campaign name")).not.toHaveValue("");
  await page.getByLabel("Campaign name").fill("The Sunken Crown");
  await page.getByRole("button", { name: "Save and continue" }).click();

  // Session zero.
  await page.getByLabel("Schedule, snacks and absences").uncheck();
  await page.getByRole("button", { name: "Create session zero" }).click();
  await expect(page.getByRole("heading", { name: "8. Expand later" })).toBeVisible();
  await expect(page.getByText("7 of 7 steps done")).toBeVisible();

  // A saved step shows what it made and can't be saved twice.
  await page.getByRole("navigation", { name: "Setup steps" }).getByRole("button", { name: /Starting place/ }).click();
  await expect(page.getByRole("link", { name: "Ysolde Varn" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save and continue" })).toHaveCount(0);
  await expect(page.getByLabel("Name", { exact: true })).toBeDisabled();
});

test("campaign setup: the starting place AI fills the three people, and extra picks can be removed (note on #344)", async ({ page }) => {
  await page.goto("/dev/m2/setup-ai");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole("navigation", { name: "Setup steps" }).getByRole("button", { name: /Starting place/ }).click();
  await page.getByRole("button", { name: "Suggest with AI" }).click();
  const list = page.getByRole("list", { name: "Suggested starting places" });
  await list.getByRole("button", { name: /^Duskport — houses on stilts/ }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Duskport");
  await expect(page.getByLabel("Three fantastic details, one per line")).toHaveValue(/^houses on stilts over black water\nbells toll/);
  await expect(page.getByLabel("Person 1 name")).toHaveValue("Ysolde Varn");
  await expect(page.getByLabel("Person 1 role")).toHaveValue("harbormaster who owes the Tide Guild and wants out");
  await expect(page.getByLabel("Person 3 name")).toHaveValue("Old Pell");
  await page.getByRole("button", { name: "Clear starting place" }).click();
  await expect(page.getByLabel("Person 1 name")).toHaveValue("");

  // Two truths picked; the extra one comes off with ×.
  await page.getByRole("navigation", { name: "Setup steps" }).getByRole("button", { name: /Truths/ }).click();
  await page.getByRole("button", { name: "Suggest with AI" }).click();
  const truths = page.getByRole("list", { name: "Suggested truths" });
  await truths.getByRole("button", { name: /sea rises/ }).click();
  await truths.getByRole("button", { name: /Tide Guild may light/ }).click();
  await expect(truths.getByRole("button", { name: /sea rises/ })).toHaveCount(0);
  await expect(page.getByLabel("Truth 2", { exact: true })).toHaveValue(/Tide Guild may light/);
  await page.getByRole("button", { name: "Remove truth 2" }).click();
  await expect(page.getByText("Creates 1 entry")).toBeVisible();
});

test("campaign setup: a #step= link opens that step", async ({ page }) => {
  await page.goto("/dev/m2/setup#step=town");
  await expect(page.getByRole("heading", { name: "3. Starting place" })).toBeVisible();
  await page.evaluate(() => (window.location.hash = "step=fronts"));
  await expect(page.getByRole("heading", { name: "5. Threats" })).toBeVisible();
});

test("campaign setup: the AI button sits at the top of Starting place, Truths and Threats (card #387)", async ({ page }) => {
  await page.goto("/dev/m2/setup-ai");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const steps = page.getByRole("navigation", { name: "Setup steps" });
  const top = async (first: import("@playwright/test").Locator) => {
    const ai = await page.getByRole("button", { name: "Suggest with AI" }).boundingBox();
    const field = await first.boundingBox();
    expect(ai && field && ai.y < field.y).toBe(true);
  };
  await steps.getByRole("button", { name: /Starting place/ }).click();
  await top(page.getByLabel("Name", { exact: true }));
  await steps.getByRole("button", { name: /Truths/ }).click();
  await top(page.getByLabel("Truth 1", { exact: true }));
  await steps.getByRole("button", { name: /Threats/ }).click();
  await top(page.getByLabel("Threat 1 name"));
  // Options open at the top too, and a pick still fills the box below.
  await page.getByRole("button", { name: "Suggest with AI" }).click();
  const list = page.getByRole("list", { name: "Suggested threats" });
  expect((await list.boundingBox())!.y).toBeLessThan((await page.getByLabel("Threat 1 name").boundingBox())!.y);
  await list.getByRole("button").first().click();
  await expect(page.getByLabel("Threat 1 name")).not.toHaveValue("");
});
