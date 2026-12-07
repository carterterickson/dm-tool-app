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
  await steps.getByRole("button", { name: /^Look back/ }).click();
  await expect(page.getByRole("button", { name: "Put this shape in the box" })).toHaveCount(0);
  const add = page.getByLabel("Add a note to Look back");
  await add.fill("The harbormaster owes Tamsin a favor now");
  await add.press("Enter");
  await expect(page.getByRole("list", { name: "Look back notes" })).toContainText("The harbormaster owes Tamsin a favor now");
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page.getByRole("button", { name: "Done: The PCs" }).click();
  await expect(steps.getByRole("button", { name: "Look back, ready" })).toBeVisible();
  await expect(steps.locator("[aria-current=step]")).toHaveAccessibleName(/^The PCs/);
  await steps.getByRole("button", { name: "Look back, ready" }).click();
  await page.getByRole("button", { name: "Not done yet" }).click();
  await expect(steps.getByRole("button", { name: /^Look back, 0 of 1/ })).toBeVisible();
});

test("The PCs: pick who gets the spotlight, the kind of moment, and the block it goes in", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  const steps = page.getByRole("navigation", { name: "Prep steps" });
  // Put two blocks on tonight's list first, so the moment has somewhere to go.
  await steps.getByRole("button", { name: /^Plan tonight/ }).click();
  const shelf = page.getByRole("region", { name: "Your shelf" });
  await shelf.getByRole("button", { name: "Add Squeeze Old Pell" }).click();
  await shelf.getByRole("button", { name: "Add Ghouls rise in the nave" }).click();
  await steps.getByRole("button", { name: /^The PCs/ }).click();
  const who = page.getByRole("group", { name: "Who gets the spotlight tonight?" });
  await expect(who.getByRole("button", { name: /Rook/ })).toContainText("Waited longest");
  await expect(page.getByRole("textbox", { name: /^Add a note/ })).toHaveCount(0);
  await who.getByRole("button", { name: /Rook/ }).click();
  await expect(who.getByRole("button", { name: /Rook/ })).toHaveAttribute("aria-pressed", "true");
  const card = page.getByRole("region", { name: "Spotlight: Rook" });
  await card.getByLabel("Kind of moment").selectOption({ label: "A lore reveal about them" });
  await expect(card).toContainText("What do they learn about their past, people or power?");
  await card.getByRole("textbox", { name: "Rook: what happens" }).fill("Old Pell knew Rook's brother");
  await card.getByLabel("Put it in").selectOption({ label: "Squeeze Old Pell" });
  await expect(card.getByLabel("Put it in")).toHaveValue(/[0-9a-f-]{36}/);
  await who.getByRole("button", { name: /Rook/ }).click();
  await expect(card).toHaveCount(0);
});

test("World turn: tracked things move by Stays / +1 / +2, news attaches, Apply locks the list", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  await page.getByRole("navigation", { name: "Prep steps" }).getByRole("button", { name: /^World turn/ }).click();
  const list = page.getByRole("list", { name: "Tracked in your world" });
  await expect(list.getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Nothing moves yet" })).toBeDisabled();
  const guild = list.getByRole("group", { name: "The Tide Guild: how far it moves" });
  await guild.getByRole("button", { name: "+2" }).click();
  await expect(guild.getByRole("button", { name: "+2" })).toHaveAttribute("aria-pressed", "true");
  await list.getByRole("group", { name: "The Drowned King (front): how far it moves" }).getByRole("button", { name: "Next portent" }).click();
  await page.getByText("Something new happened…").click();
  await page.getByLabel("What happened").fill("The harbor chain is sold to the Guild");
  await page.getByLabel("It's about").selectOption({ label: "The Tide Guild" });
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("list", { name: "New this week" })).toContainText("The harbor chain is sold to the Guild · The Tide Guild");
  await page.getByRole("button", { name: "Apply 3 changes to the world" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Applied" })).toBeVisible();
  await expect(guild.getByRole("button", { name: "+1" })).toBeDisabled();
});

test("Plan tonight: the session's length sets the slots, and the open slot recommends blocks with reasons", async ({ page }) => {
  await page.goto("/dev/m1/prep", { waitUntil: "networkidle" });
  await page.getByRole("navigation", { name: "Prep steps" }).getByRole("button", { name: /^Plan tonight/ }).click();
  const tonight = page.getByRole("region", { name: "Tonight's blocks", exact: true });
  await expect(tonight).toContainText("2 h 35 m of play after recap and a break · 4 blocks fit");
  await expect(tonight.getByRole("listitem")).toHaveCount(4);
  await tonight.getByLabel("How long we play").selectOption("2");
  await expect(tonight).toContainText("1 h 50 m of play after recap · 3 blocks fit");
  await expect(tonight.getByRole("listitem")).toHaveCount(3);
  const ideas = tonight.getByRole("group", { name: "Recommended for this slot" });
  await expect(ideas.getByRole("button", { name: /^Add .* to this slot$/ })).toHaveCount(3);
  await expect(ideas).toContainText("Fits the Hook slot");
  await ideas.getByRole("button", { name: "Add Fire at the Drowned Eel to this slot" }).click();
  await expect(tonight.getByRole("listitem").first()).toContainText("Strong startFire at the Drowned Eel");
  await expect(tonight.getByRole("listitem").nth(1)).toContainText("Block 2 · Obstacle");
  await expect(ideas).toContainText("Fits the Obstacle slot");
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
