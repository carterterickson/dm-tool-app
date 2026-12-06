import { expect, test } from "@playwright/test";

test("reads a scanned stat block from a PDF and previews it", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "PDF import is a laptop task");
  test.setTimeout(120_000);
  await page.goto("/dev/import");
  await page
    .getByLabel("PDF on this computer")
    .setInputFiles("tests/e2e/fixtures/marsh-wyrd-scan.pdf");

  const pageImage = page.getByAltText("Page 1");
  await expect(pageImage).toBeVisible();
  await expect(page.getByText("/ 1", { exact: true })).toBeVisible();

  // The page's framed box is offered as a one-click selection.
  await expect(
    page.getByRole("button", { name: "Use found box 1" }),
  ).toBeVisible();

  // Drag a box around the stat block in the right column.
  const box = await pageImage.boundingBox();
  if (!box) throw new Error("page image not laid out");
  await page.mouse.move(box.x + box.width * 0.49, box.y + box.height * 0.05);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.95, box.y + box.height * 0.77, {
    steps: 5,
  });
  await page.mouse.up();
  await page.getByRole("button", { name: "Read selection" }).click();

  const preview = page.getByLabel("Preview");
  await expect(preview.getByText("Marsh Wyrd", { exact: true })).toBeVisible({
    timeout: 90_000,
  });
  await expect(preview).toContainText("AC 15 · HP 85 (10d10+30) · CR 1/2");
  await expect(preview).toContainText("STR 16");
  await expect(preview).toContainText("3 actions");

  // The homebrew block breaks the game's math in a few places (DEX and WIS saves,
  // two skills). Saving stays locked until each flag is fixed or ticked.
  const save = page.getByRole("button", { name: "Save to book" });
  const checks = page.getByRole("group", { name: "Checks" });
  await expect(checks).toContainText('DEX save is unclear (read "+4").');
  await expect(checks).toContainText(
    "deception +7 doesn't fit CHA +4 and PB +2.",
  );
  await expect(save).toBeDisabled();
  await expect(
    page.getByText(/items? to fix or confirm before saving/),
  ).toBeVisible();
  const boxes = checks.getByRole("checkbox");
  // Every flag on this block can be confirmed as printed; none is fix-only.
  await expect(checks.getByRole("checkbox", { disabled: true })).toHaveCount(0);
  for (let i = 0; i < (await boxes.count()); i++) await boxes.nth(i).check();
  await expect(save).toBeEnabled();
  await page.screenshot({
    path: "test-results/pdf-import.png",
    fullPage: true,
  });
});

test("reads a 2014-layout block, fixes it from the PDF's text layer, and asks about a disagreement", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "PDF import is a laptop task");
  test.setTimeout(120_000);
  await page.goto("/dev/import");
  await page
    .getByLabel("PDF on this computer")
    .setInputFiles("tests/e2e/fixtures/bog-lurker-2014-scan.pdf");
  await page.getByRole("button", { name: "Use found box 1" }).click();
  await page.getByRole("button", { name: "Read selection" }).click();

  const preview = page.getByLabel("Preview");
  await expect(preview.getByText("Bog Lurker", { exact: true })).toBeVisible({
    timeout: 90_000,
  });
  // The scan's smudged "AC 1A" came from the text layer instead, and the tool says so.
  await expect(preview).toContainText("AC 14 · HP 39 (6d8+12) · CR 2");
  await expect(preview).toContainText("STR 16");
  const fixed = page.getByLabel("Fixed automatically");
  await fixed.getByText(/Fixed automatically/).click();
  await expect(fixed).toContainText("AC: the OCR couldn't read this");

  // The scan says swim 30 ft., the text layer 20 ft.: only the book can settle it.
  const checks = page.getByRole("group", { name: "Checks" });
  await expect(checks).toContainText(
    "Speed: the OCR and the PDF's own text layer disagree.",
  );
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(500); // let colour transitions finish
    await page.screenshot({
      path: `test-results/pdf-import-2014-choice-${scheme}.png`,
      fullPage: true,
    });
  }
  await page.emulateMedia({ colorScheme: "light" });
  // The tool also runs a sharper third read in the background. When it finishes first and
  // matches one side, it settles the disagreement itself and the choice goes away, so the
  // click is only needed while the choice is still on screen.
  await checks
    .getByRole("button", { name: "walk 30 ft., swim 30 ft." })
    .click({ timeout: 5_000 })
    .catch(() => expect(fixed).toContainText("sharper third read"));
  await expect(page.getByLabel("Checks", { exact: true })).toContainText(
    "Every number passed the math checks.",
  );
  await page.screenshot({
    path: "test-results/pdf-import-2014.png",
    fullPage: true,
  });
});
