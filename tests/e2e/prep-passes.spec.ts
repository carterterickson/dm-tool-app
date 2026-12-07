import { expect, test } from "@playwright/test";

// Prep rework (Carter, Dec 7): 8 steps in three groups, one chunked bar, no checkboxes.
test("prep: plan tonight's blocks, see the strong start, develop one, add a spare", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  await expect(steps.getByRole("button")).toHaveCount(8);
  for (const g of ["Ready to play", "Build it", "Lock in"]) await expect(steps).toContainText(g);
  const progress = page.getByRole("progressbar", { name: "Steps ready" });
  const before = Number(await progress.getAttribute("aria-valuenow"));

  await steps.getByRole("button", { name: /^Plan tonight/ }).click();
  const shelf = page.getByRole("region", { name: "Your shelf" });
  await shelf.getByRole("searchbox", { name: "Find a block" }).fill("pell");
  await shelf.getByRole("button", { name: "Add Squeeze Old Pell" }).click();
  await shelf.getByRole("searchbox", { name: "Find a block" }).fill("");
  await shelf.getByLabel("Block type").selectOption("fight");
  await expect(shelf.getByRole("button", { name: /^Add / })).toHaveCount(2);
  await shelf.getByRole("button", { name: "Add Fire at the Drowned Eel" }).click();
  await shelf.getByLabel("Block type").selectOption("");
  await shelf.getByRole("button", { name: "Add Race the tide to Lanternrock" }).click();
  const tonight = page.getByRole("region", { name: "Tonight's blocks", exact: true });
  await tonight.getByRole("button", { name: "Move Fire at the Drowned Eel up" }).click();
  await expect(tonight.getByRole("listitem").first()).toContainText("Strong startFire at the Drowned Eel");
  await expect(steps.getByRole("button", { name: "Plan tonight, ready" })).toBeVisible();
  await expect(progress).toHaveAttribute("aria-valuenow", String(before + 1));

  // Next goes to the strong start, which is tonight's first block.
  await page.getByRole("button", { name: "Next: Strong start" }).click();
  await expect(page.getByRole("heading", { name: "Strong start", level: 3 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Strong start" })).toContainText("Fire at the Drowned Eel");

  await steps.getByRole("button", { name: /^Develop blocks/ }).click();
  const fire = page.getByRole("list", { name: "Blocks to deepen" }).getByRole("listitem").filter({ hasText: "Fire at the Drowned Eel" });
  await expect(fire.getByLabel("2 of 6 done")).toBeVisible();
  await fire.getByRole("textbox", { name: "Secret or lore tie, Fire at the Drowned Eel" }).fill("The fire was set to hide the cut lamp valve.");
  await fire.getByRole("textbox", { name: "NPC lines, Fire at the Drowned Eel" }).click();
  await expect(fire.getByLabel("3 of 6 done")).toBeVisible();
  await fire.getByRole("button", { name: "Good enough" }).click();
  await expect(fire).toContainText("✓ Deep");

  await steps.getByRole("button", { name: /^Spares/ }).click();
  const spare = page.getByRole("region", { name: "Add a spare" });
  await expect(spare.getByRole("button", { name: "Add Squeeze Old Pell" })).toHaveCount(0);
  await spare.getByRole("button", { name: "Add Ghouls rise in the nave" }).click();
  await expect(page.getByRole("region", { name: "Spare blocks", exact: true })).toContainText("Ghouls rise in the nave");
  await expect(steps.getByRole("button", { name: "Spares, ready" })).toBeVisible();
  await expect(progress).toHaveAttribute("aria-valuenow", String(before + 2));
});

test("prep: a note step has no checkboxes or fill-in shape; Done marks it ready and moves on", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  await steps.getByRole("button", { name: /^World turn/ }).click();
  await expect(page.getByRole("button", { name: "Put this shape in the box" })).toHaveCount(0);
  const add = page.getByLabel("Add a note to World turn");
  await add.fill("The Tide Guild buys the harbor chain");
  await add.press("Enter");
  const notes = page.getByRole("list", { name: "World turn notes" });
  await expect(notes).toContainText("The Tide Guild buys the harbor chain");
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page.getByRole("button", { name: "Done: Plan tonight" }).click();
  await expect(steps.getByRole("button", { name: "World turn, ready" })).toBeVisible();
  await expect(steps.locator("[aria-current=step]")).toHaveAccessibleName(/^Plan tonight/);
  await steps.getByRole("button", { name: "World turn, ready" }).click();
  await page.getByRole("button", { name: "Not done yet" }).click();
  await expect(steps.getByRole("button", { name: /^World turn, 0 of 1/ })).toBeVisible();
});

test("prep: the reference for each step sits beside it on laptops and in a sheet on phones", async ({ page, isMobile }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  await page.getByRole("navigation", { name: "Prep steps" }).getByRole("button", { name: /^The PCs/ }).click();
  if (isMobile) {
    await page.getByRole("button", { name: "Reference", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Reference for this step" });
    await expect(sheet).toContainText("Mira");
  } else {
    const side = page.getByRole("complementary", { name: "For this step" });
    await expect(side).toBeVisible();
    await expect(side).toContainText("Mira");
    await expect(side).toBeInViewport();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
