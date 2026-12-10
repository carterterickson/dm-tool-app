import { expect, test } from "@playwright/test";

test("add an NPC in four steps with taps, an AI line, and Create and add another", async ({ page }) => {
  await page.goto("/dev/m1/add");
  await expect(page.getByRole("heading", { name: "What do you want to add?" })).toBeVisible();
  await page.getByRole("button", { name: "People", exact: true }).click();
  await page.getByRole("option", { name: /^NPC/ }).click();

  await expect(page.getByRole("heading", { name: "What's their name?" })).toBeVisible();
  await page.getByLabel("Name").fill("Vessa Thorn");
  await page.getByRole("button", { name: "Next" }).click();

  await expect(page.getByRole("heading", { name: "Pick what fits. Skip anything." })).toBeVisible();
  // Long lists are dropdowns with search, not rows of chips; you can type your own role.
  await page.getByRole("button", { name: /^Role:/ }).click();
  await page.getByLabel("Search Role").fill("Smug");
  await page.getByRole("option", { name: "Smuggler" }).click();
  await expect(page.getByRole("button", { name: "Role: Smuggler" })).toBeVisible();
  await page.getByRole("button", { name: /^Role:/ }).click();
  await page.getByLabel("Search Role").fill("Lighthouse keeper");
  await page.getByRole("option", { name: "Use “Lighthouse keeper”" }).click();
  await expect(page.getByRole("button", { name: "Role: Lighthouse keeper" })).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();

  await page.getByRole("button", { name: "Suggest 3 from your lore" }).click();
  const first = page.getByRole("group", { name: "Suggestions" }).getByRole("button").first();
  await first.click();
  await expect(page.getByLabel("One line")).toHaveValue(/Vessa Thorn wants/);
  await page.getByRole("button", { name: "Next" }).click();

  await expect(page.getByRole("heading", { name: "Ready to add Vessa Thorn" })).toBeVisible();
  await expect(page.getByText("Role: Lighthouse keeper")).toBeVisible();
  await expect(page.getByRole("button", { name: /Draft the rest with AI/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Fill it in myself/ })).toBeVisible();
  await page.getByRole("button", { name: "Save and add another" }).click();
  await expect(page.getByRole("status")).toContainText("Added Vessa Thorn");
  await expect(page.getByLabel("Name")).toHaveValue("");
});

test("Create now skips ahead and opens the new entry", async ({ page }) => {
  await page.goto("/dev/m1/add?type=scene");
  await expect(page.getByRole("heading", { name: "What's the scene called?" })).toBeVisible();
  await page.getByLabel("Name").press("Enter");
  await page.getByRole("button", { name: "Create now" }).click();
  await expect(page).toHaveURL(/\/dev\/m1\/form/);
});

test("non-lore picks like Map leave for their own page", async ({ page }) => {
  await page.goto("/dev/m1/add");
  await page.getByLabel("Search what to add").fill("map");
  const nav = page.waitForRequest((r) => r.url().includes("/maps"));
  await page.getByRole("option", { name: /^Map/ }).click();
  await nav;
});

test("Quick idea opens the inbox instead of the guided steps", async ({ page }) => {
  await page.goto("/dev/m1/add");
  await page.getByLabel("Search what to add").fill("quick idea");
  const nav = page.waitForRequest((r) => r.url().includes("/inbox"));
  await page.getByRole("option", { name: /^Quick idea/ }).click();
  await nav;
});

test("describing it in the search box guesses the type and carries the words as its one line", async ({ page }) => {
  await page.goto("/dev/m1/add");
  await page.getByLabel("Search what to add").fill("a smuggler captain who owes Ysolde money");
  const guess = page.getByRole("group", { name: "Best guess" });
  await expect(guess).toContainText("Looks like an NPC");
  await expect(guess).toContainText("linked to Ysolde Varn");
  await guess.getByRole("option", { name: /NPC/ }).click();
  await expect(page.getByRole("heading", { name: "What's their name?" })).toBeVisible();
  await page.getByLabel("Name").fill("Vessa");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByLabel("One line")).toHaveValue("a smuggler captain who owes Ysolde money");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Connected to")).toBeVisible();
});

test("all eight group buttons show on the first laptop screen", async ({ page, isMobile }) => {
  test.skip(isMobile, "phone gets a category grid instead");
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/dev/m1/lore");
  const dialog = page.getByRole("dialog", { name: "Create new" });
  await expect(async () => {
    await page.keyboard.press("n");
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  for (const g of ["People", "Places", "Factions & gods", "Story", "Session prep", "Props", "Rules", "Notes"])
    await expect(dialog.getByRole("group", { name: "Groups" }).getByRole("button", { name: g, exact: true })).toBeInViewport();
  // The last group opens and its kinds still fit on the first screen.
  await dialog.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(dialog.getByRole("option", { name: /Quick idea/ })).toBeInViewport();
});

test("phone shows all eight group buttons up top", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone layout");
  await page.goto("/dev/m1/add");
  const groups = page.getByRole("group", { name: "Groups" });
  for (const g of ["People", "Places", "Factions & gods", "Story", "Session prep", "Props", "Rules", "Notes"])
    await expect(groups.getByRole("button", { name: g, exact: true })).toBeInViewport();
});

test("random generators: a name with filters, the empty picks, and a line; your own roles come back", async ({ page }) => {
  await page.goto("/dev/m1/add?type=npc");
  const gen = page.getByRole("group", { name: "Generator" });
  await gen.getByLabel("Gender").selectOption("feminine");
  await gen.getByLabel("Ancestry").selectOption({ label: "Dwarf" });
  await gen.getByLabel("Class").selectOption("cleric");
  await gen.getByRole("button", { name: "Random name" }).click();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(/^(Sister|Mother) \S+ \S+$/);
  const first = await page.getByLabel("Name", { exact: true }).inputValue();
  await gen.getByRole("button", { name: "Another" }).click();
  await expect(page.getByRole("group", { name: "Earlier rolls" }).getByRole("button", { name: first })).toBeVisible();
  // The world's own cultures are offered too.
  await expect(gen.getByLabel("Ancestry").locator("optgroup[label='Your cultures'] option")).toHaveText(["Duskport"]);
  await page.getByRole("button", { name: "Next" }).click();

  await page.getByRole("button", { name: /^Role:/ }).click();
  await expect(page.getByRole("option", { name: "Commoner" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Roll the empty ones" }).click();
  await expect(page.getByRole("button", { name: /^Role: (?!none)/ })).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();

  await page.getByRole("button", { name: "Random line" }).click();
  await expect(page.getByLabel("One line")).toHaveValue(/ who wants /);
});

test("after a save, Back and a new add both start at the picker, not the saved entry", async ({ page }) => {
  await page.goto("/dev/m1/add");
  await page.getByRole("button", { name: "People", exact: true }).click();
  await page.getByRole("option", { name: /^NPC/ }).click();
  await page.getByLabel("Name", { exact: true }).fill("Miran Brivvalo");
  await page.getByRole("button", { name: "Next" }).click();
  // The preview stands a sample page in for the new entry.
  await page.getByRole("button", { name: "Create now" }).click();
  await expect(page).toHaveURL(/\/dev\/m1\/form/);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "What do you want to add?" })).toBeVisible();
  await expect(page.getByText("Miran Brivvalo")).toHaveCount(0);
});

test("Discard at any step asks once, then goes back to the picker", async ({ page }) => {
  await page.goto("/dev/m1/add?type=npc");
  await page.getByLabel("Name", { exact: true }).fill("Vessa");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  const ask = page.getByRole("alertdialog", { name: "Discard this NPC?" });
  await expect(ask).toContainText("Discard Vessa? Nothing has been saved yet.");
  await ask.getByRole("button", { name: "Keep going" }).click();
  await expect(ask).toHaveCount(0);
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await page.getByRole("button", { name: "Discard it" }).click();
  await expect(page.getByRole("heading", { name: "What do you want to add?" })).toBeVisible();
  await expect(page).not.toHaveURL(/type=npc/);
});

test("the full form has dice for the name, summary and NPC fields", async ({ page }) => {
  await page.goto("/dev/m1/form");
  const name = page.getByRole("textbox", { name: "Name", exact: true });
  await page.getByRole("group", { name: "Generator" }).getByRole("button", { name: "Random name" }).click();
  await expect(name).not.toHaveValue("Ysolde Varn");
  await page.getByRole("button", { name: "Random summary" }).click();
  await expect(page.getByRole("textbox", { name: /^Summary/ })).toHaveValue(/ who wants /);
  await page.getByRole("button", { name: "Random wants" }).click();
  await expect(page.getByRole("textbox", { name: /^Wants/ })).not.toHaveValue("Keep the guild's books hidden");
});
