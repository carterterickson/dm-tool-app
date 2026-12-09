import { expect, test } from "@playwright/test";

// Card #426: every AI suggestion can be changed before it's added.
test.describe("Edit AI suggestions before they're added", () => {
  test("a clue option, puzzle parts and encounter notes save what the DM typed", async ({ page }) => {
    await page.goto("/dev/ui/ai-edit", { waitUntil: "networkidle" });

    // Clues: Edit opens the option in a box; Add clue adds the edited text.
    await page.getByRole("button", { name: "Suggest clues with AI" }).click();
    const list = page.getByRole("group", { name: "AI suggestions" });
    await expect(list.getByRole("button", { name: "Edit" })).toHaveCount(3);
    await list.getByRole("button", { name: "Edit" }).first().click();
    await list.getByLabel("Edit the suggestion").fill("Tar on Ysolde's gloves — the laundress at the Gull & Anchor");
    await list.getByRole("button", { name: "Add clue" }).click();
    await expect(page.getByRole("status").filter({ hasText: "would add" })).toHaveText("Preview: would add “Tar on Ysolde's gloves”.");
    // The added option leaves the list; the rest can still be picked as is.
    await expect(list.getByRole("button", { name: "Edit" })).toHaveCount(2);

    // Puzzle parts arrive in boxes; Keep saves what's in them.
    await page.getByRole("button", { name: /Write the missing hints/ }).click();
    const hint1 = page.getByRole("textbox", { name: "Hint 1 (gentle)" });
    await expect(hint1).toHaveValue("The dust on the middle bell is thinner.");
    // Clearing a box keeps it open for the new text (review on #490).
    await hint1.fill("");
    await expect(hint1).toBeVisible();
    await hint1.fill("The middle bell is the only clean one.");
    await page.getByRole("button", { name: "Keep these" }).click();
    await expect(page.getByRole("status").filter({ hasText: "would save" })).toContainText("The middle bell is the only clean one.");

    // Encounter notes are editable before they're added.
    await page.getByRole("button", { name: "Make it interesting with AI" }).click();
    await page.getByRole("button", { name: "Edit before adding" }).click();
    const notes = page.getByRole("textbox", { name: /Make it interesting: notes/ });
    await expect(notes).toHaveValue(/Rotten pier/);
    await notes.fill("");
    await expect(notes).toBeVisible();
    await notes.fill("Terrain: a burning pier.");
    await page.getByRole("button", { name: "Add to the encounter's notes" }).click();
    await expect(page.getByRole("status").filter({ hasText: "would add these notes" })).toHaveText("Preview: would add these notes: Terrain: a burning pier.");
  });
});
