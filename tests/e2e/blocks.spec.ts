import { expect, test } from "@playwright/test";

test("make a Talk + Interrogate block and find it under Talk and under Reveal", async ({ page }) => {
  await page.goto("/dev/m1/blocks/new");
  await expect(page.getByRole("heading", { name: "What kind of block?" })).toBeVisible();
  // Sorted list by group, and typing narrows it.
  await expect(page.getByRole("group", { name: "Action" }).getByRole("button")).toHaveText([/Chase/, /Fight/, /Heist or sneak/]);
  await page.getByLabel("Type to find a block type").fill("tal");
  await expect(page.getByRole("group", { name: "Action" })).toHaveCount(0);
  await page.getByRole("button", { name: /^Talk/ }).click();

  await expect(page.getByRole("heading", { name: "What kind of talk?" })).toBeVisible();
  await page.getByRole("button", { name: /^Interrogate/ }).click();

  await expect(page.getByRole("heading", { name: "What's its job in the session?" })).toBeVisible();
  await page.getByRole("button", { name: /^Reveal/ }).click();

  await expect(page.getByText("Talk · Interrogate · Reveal")).toBeVisible();
  await page.getByLabel("Name").fill("Squeeze the ferryman");
  await page.getByLabel("What they know").fill("Who crossed the river at midnight");
  await page.getByLabel("The lie they tell first").fill("He was asleep");
  await expect(page.getByLabel("What cracks them")).toBeVisible();
  await page.getByRole("button", { name: "Save block" }).click();

  await expect(page.getByRole("status")).toContainText("Saved Squeeze the ferryman");
  const mine = page.getByRole("list", { name: "Your blocks" });
  await expect(mine.getByText("Squeeze the ferryman")).toBeVisible();

  await page.getByLabel("Type", { exact: true }).selectOption("talk");
  await expect(mine.getByText("Squeeze the ferryman")).toBeVisible();
  await expect(mine.getByText("Ghouls rise in the nave")).toHaveCount(0);

  await page.getByLabel("Type", { exact: true }).selectOption("");
  await page.getByLabel("Job", { exact: true }).selectOption("reveal");
  await expect(mine.getByText("Squeeze the ferryman")).toBeVisible();
  await expect(mine.getByText("Dinner at the manor")).toHaveCount(0);
});

test("a starter block opens the flow at Details with its type, variant and job set", async ({ page }) => {
  await page.goto("/dev/m1/blocks");
  await page.getByRole("tab", { name: /Starter library/ }).click();
  await expect(page.getByText(/Lazy GM's Resource Document by Michael E. Shea/)).toBeVisible();
  await page.getByRole("link", { name: "Use Bandits at the shop" }).click();
  await expect(page.getByText("Fight · Ambush · Hook")).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveValue("Bandits at the shop");
  await expect(page.getByLabel("Hidden where")).toBeVisible();
});

test("after saving a block, Use this on a starter opens that starter, and New block starts fresh (note #307)", async ({ page }) => {
  await page.goto("/dev/m1/blocks/new");
  await page.getByRole("button", { name: /^Talk/ }).click();
  await page.getByRole("button", { name: /^Bargain/ }).click();
  await page.getByRole("button", { name: /^Hook/ }).click();
  await page.getByLabel("Name").fill("My first block");
  // A name alone isn't enough to save (Carter's #450): it says what's missing.
  await expect(page.getByRole("button", { name: "Save block" })).toBeDisabled();
  await expect(page.getByText("Add 2 more answers to save.")).toBeVisible();
  await page.getByLabel("What they offer").fill("Safe passage past the reef");
  await page.getByLabel("What they want in return").fill("The captain's log");
  await page.getByRole("button", { name: "Save block" }).click();
  await expect(page.getByRole("status")).toContainText("Saved My first block");

  await page.getByRole("tab", { name: /Starter library/ }).click();
  await page.getByRole("link", { name: "Use Bandits at the shop" }).click();
  await expect(page.getByLabel("Name")).toHaveValue("Bandits at the shop");
  await expect(page.getByText("Fight · Ambush · Hook")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save block" })).toBeEnabled();

  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("link", { name: "New block" }).click();
  await expect(page.getByRole("heading", { name: "What kind of block?" })).toBeVisible();
});
