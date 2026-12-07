import { expect, test } from "@playwright/test";

// Stage 3 (flows workshop, Carter Dec 6): prep in three passes, built from tonight's blocks.
test("prep in three passes: pick 3 blocks in order, deepen one, add a spare", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  await expect(page.getByText("Prep in three passes.")).toBeVisible();
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  const progress = page.getByRole("progressbar", { name: "Steps ready" });
  const before = Number(await progress.getAttribute("aria-valuenow"));

  // Pass 1: pick tonight's blocks. The first one is the strong start.
  await steps.getByRole("button", { name: "Pick tonight's blocks" }).click();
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
  await expect(tonight.getByRole("listitem").first()).toContainText("Strong startSqueeze Old Pell");
  await tonight.getByRole("button", { name: "Move Fire at the Drowned Eel up" }).click();
  await expect(tonight.getByRole("listitem").first()).toContainText("Strong startFire at the Drowned Eel");
  await expect(tonight).toContainText("3 blocks");
  await expect(steps.getByRole("button", { name: "Pick tonight's blocks, ready" })).toBeVisible();
  await expect(progress).toHaveAttribute("aria-valuenow", String(before + 1));

  // Pass 2: deepen. The first block not yet deep is open; what's written already counts.
  await page.getByRole("button", { name: "Good enough, next: Deepen each block" }).click();
  const deepen = page.getByRole("list", { name: "Blocks to deepen" });
  const fire = deepen.getByRole("listitem").filter({ hasText: "Fire at the Drowned Eel" });
  await expect(fire.getByLabel("2 of 6 done")).toBeVisible();
  await fire.getByRole("textbox", { name: "Secret or lore tie, Fire at the Drowned Eel" }).fill("The fire was set to hide the cut lamp valve.");
  await fire.getByRole("textbox", { name: "NPC lines, Fire at the Drowned Eel" }).click();
  await expect(fire.getByLabel("3 of 6 done")).toBeVisible();
  await fire.getByRole("button", { name: "Skip: Handout or puzzle, Fire at the Drowned Eel" }).click();
  await expect(fire.getByLabel("4 of 6 done")).toBeVisible();
  await fire.getByRole("button", { name: "Good enough" }).click();
  await expect(fire).toContainText("✓ Deep");
  await expect(steps.getByRole("button", { name: /Deepen each block/ })).toContainText("1 of 3 blocks deep");

  // Pass 3: a spare block for the freeze kit, from blocks not already tonight.
  await steps.getByRole("button", { name: "Spare blocks and freeze kit" }).click();
  const spare = page.getByRole("region", { name: "Add a spare" });
  await expect(spare.getByRole("button", { name: "Add Squeeze Old Pell" })).toHaveCount(0);
  await spare.getByRole("button", { name: "Add Ghouls rise in the nave" }).click();
  await expect(page.getByRole("region", { name: "Spare blocks", exact: true })).toContainText("Ghouls rise in the nave");
  await expect(steps.getByRole("button", { name: "Spare blocks and freeze kit, ready" })).toBeVisible();
  await expect(progress).toHaveAttribute("aria-valuenow", String(before + 2));
});
