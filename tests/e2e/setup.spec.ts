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

  await page.getByLabel("Truths, one per line").fill("The sea rises every year\nThe Tide Guild owns every dock\nMagic is feared");
  await expect(page.getByText("Creates 3 entries")).toBeVisible();
  await page.getByRole("button", { name: "Save and continue" }).click();

  // Starting place.
  await page.getByLabel("Name", { exact: true }).fill("Duskport");
  await page.getByLabel("Three fantastic details, one per line").fill("Stilts\nBells\nTar");
  await page.getByLabel("Person 1 name").fill("Ysolde Varn");
  await page.getByLabel("Person 1 role").fill("Harbormaster");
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
