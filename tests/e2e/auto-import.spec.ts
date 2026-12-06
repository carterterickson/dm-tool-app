import { expect, test } from "@playwright/test";

test("finds and reads every spell in a whole PDF", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "Importing a book is a laptop task");
  test.setTimeout(180_000);
  await page.goto("/dev/auto-import");
  await page
    .getByLabel("PDF on this computer")
    .setInputFiles("tests/e2e/fixtures/homebrew-spells.pdf");
  await page.getByLabel("Stat blocks").uncheck();
  await page.getByRole("button", { name: /^Import pages 1–2/ }).click();
  const progress = page.getByLabel("Progress");
  // The sample book isn't in the database, so nothing saves; every spell is still
  // found, read and checked, which is what this proves.
  await expect(page.getByRole("status")).toHaveText("Done.", {
    timeout: 150_000,
  });
  for (const name of ["Ember Lance", "Frost Needle", "Gloom Veil", "Rootbind"])
    await expect(progress).toContainText(name);
  await expect(progress.getByText("(p. 1)")).toHaveCount(4);
  await page.screenshot({
    path: "test-results/auto-import.png",
    fullPage: true,
  });
});

test("reads magic items from a PDF with no text layer", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "Importing a book is a laptop task");
  test.setTimeout(180_000);
  await page.goto("/dev/auto-import");
  await page
    .getByLabel("PDF on this computer")
    .setInputFiles("tests/e2e/fixtures/homebrew-items-scan.pdf");
  await page.getByLabel("Stat blocks").uncheck();
  await page.getByLabel("Spells").uncheck();
  await page.getByRole("button", { name: /^Import pages 1–1/ }).click();
  await expect(page.getByRole("status")).toHaveText("Done.", {
    timeout: 150_000,
  });
  const progress = page.getByLabel("Progress");
  for (const name of [
    "Lantern of Quiet Stars",
    "Thornmail Vest",
    "Cup of Brambles",
  ])
    await expect(progress).toContainText(name, { ignoreCase: true });
  await page.screenshot({
    path: "test-results/auto-import-items.png",
    fullPage: true,
  });
});
