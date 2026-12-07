import { expect, test } from "@playwright/test";

// Worldbuild buddy and World rules (switch plan Stage 6), on the dev previews. /dev/m6/idea checks
// ideas against the real Saltmarch sample world's entries.

test("the start screen shows gaps first, then pick a type, then free write", async ({ page }) => {
  await page.goto("/dev/m6");
  const gaps = page.getByRole("list", { name: "Gaps" });
  await expect(gaps.getByText("No world rules yet")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pick a type" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Free write" })).toBeVisible();
  // Gaps come before the other two.
  const y = async (name: string) => (await page.getByRole("heading", { name }).boundingBox())!.y;
  expect(await y("What’s missing?")).toBeLessThan(await y("Pick a type"));
});

test("canon check flags a planted duplicate in the Saltmarch and nothing is saved twice", async ({ page }) => {
  await page.goto("/dev/m6/idea?type=npc");
  await page.getByLabel("Name").fill("Marra Vey");
  await page.getByLabel("In one line").fill("A net-mender in Brinehold who hears the drowned.");
  await page.getByRole("button", { name: "Check canon" }).click();

  await expect(page.getByRole("heading", { name: "Canon check" })).toBeVisible();
  const dups = page.getByRole("list", { name: "Possible duplicates" });
  await expect(dups).toContainText("Possible duplicate: Mara Vey");
  // Brinehold is named in the text, so it is offered as a link, ticked.
  await expect(page.getByRole("checkbox", { name: /Brinehold/ })).toBeChecked();

  await dups.getByRole("button", { name: "Same thing" }).click();
  await expect(dups).toContainText("Same thing, not saved.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nothing left" })).toHaveText("Nothing left to save.");

  await dups.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("radio", { name: "Players know this" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toContainText("Saved Marra Vey");
});

test("3 options, then a new world rule from the idea's text", async ({ page }) => {
  await page.goto("/dev/m6/idea?type=location");
  await page.getByRole("button", { name: "Give me 3 options" }).click();
  await expect(page.getByRole("list", { name: "Options" }).getByRole("listitem")).toHaveCount(3);
  await page.getByRole("button", { name: "Use The Salt Stair" }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Details").fill("Steps cut into black rock. No one can climb them at high tide, and the drowned can never be raised from below.");
  await page.getByRole("button", { name: "Done" }).click();
  const rules = page.getByRole("list", { name: "New world rules" });
  await expect(rules).toContainText("Make this a world rule?");
  await rules.getByRole("checkbox", { name: "Yes" }).first().check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toContainText("Saved The Salt Stair and 1 world rule");
});

test("free writing is sorted into entries to check", async ({ page }) => {
  await page.goto("/dev/m6");
  await page.getByLabel("Free writing").fill("Captain Ilse Merrow: smuggler queen of Gullstone.\n\nThe Salt Stair - steps cut into the cliff below Brinehold.");
  await page.getByRole("button", { name: "Sort into entries" }).click();
  await expect(page).toHaveURL(/\/dev\/m6\/idea\?mode=write/);
  await expect(page.getByLabel(/Write anything/)).toHaveValue(/Ilse Merrow/);
  await page.getByRole("button", { name: "Sort into entries" }).click();
  const ideas = page.getByRole("list", { name: "Ideas to check" });
  await expect(ideas.getByRole("listitem", { name: "Captain Ilse Merrow" })).toBeVisible();
  await expect(ideas.getByRole("listitem", { name: "The Salt Stair" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save 2 entries" })).toBeVisible();
});

test("World rules: draft from lore, confirm one, add one by hand", async ({ page }) => {
  await page.goto("/dev/m6/rules");
  await page.getByRole("button", { name: "Draft rules from my lore" }).click();
  await expect(page.getByRole("status")).toContainText("5 drafts added");
  const magic = page.getByRole("listitem", { name: "Magic" });
  await expect(magic.getByText(/Tidecraft costs a memory/)).toBeVisible();
  await magic.getByRole("button", { name: "Confirm" }).click();
  await expect(magic.getByRole("button", { name: "Confirm" })).toHaveCount(0);
  const tone = page.getByRole("listitem", { name: "Tone" });
  await tone.getByLabel("New rule about tone").fill("Hopeful under the fog: kindness is rewarded.");
  await tone.getByRole("button", { name: "Add" }).click();
  await expect(tone.getByText("Hopeful under the fog")).toBeVisible();
});
