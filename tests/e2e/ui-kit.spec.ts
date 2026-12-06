import { expect, test } from "@playwright/test";

test("UI kit renders the shell and Verdigris tokens", async ({ page }) => {
  await page.goto("/dev/ui");
  await expect(page.getByRole("heading", { name: "UI kit" })).toBeVisible();
  await expect(page.getByLabel("World")).toHaveValue("/w/w1");
  await expect(page.getByLabel("Campaign")).toHaveValue("/w/w1/c/c1");
  const accent = await page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--accent")
      .trim(),
  );
  expect(accent).toBe("#2a6858");
  const font = await page.evaluate(
    () => getComputedStyle(document.body).fontFamily,
  );
  expect(font).toMatch(/Figtree/i);
  // Codex look (Dec 3): titles in Literata, body in Figtree.
  const title = await page.getByRole("heading", { name: "UI kit" }).evaluate((el) => getComputedStyle(el).fontFamily);
  expect(title).toMatch(/Literata/i);
});

test("empty states carry a line of DM voice; calm mode turns motion off and is remembered", async ({ page }, info) => {
  await page.goto("/dev/ui");
  await expect(page.getByText("The tavern is suspiciously quiet.")).toBeVisible();
  await expect(page.getByText("No NPCs yet.")).toBeVisible();

  const calm = info.project.name === "phone"
    ? (await page.getByRole("button", { name: "More" }).click(), page.getByRole("dialog", { name: "More areas" }).getByRole("button", { name: "Calm mode" }))
    : page.getByRole("button", { name: "Calm mode" });
  await expect(calm).toHaveAttribute("aria-pressed", "false");
  await calm.click();
  await expect(calm).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-calm", "1");
  const anim = await page.getByRole("heading", { name: "UI kit" }).evaluate((el) => getComputedStyle(el).animationName);
  expect(anim).toBe("none");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-calm", "1");
});

test("UI kit: dialog, sheet, popover, tabs and toast work by mouse and keyboard", async ({ page }) => {
  await page.goto("/dev/ui");

  await page.getByRole("button", { name: "Open dialog" }).click();
  const dialog = page.getByRole("dialog", { name: "Archive this NPC?" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Open dialog" }).click();
  await dialog.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Archived" })).toBeVisible();

  await page.getByRole("button", { name: "Open sheet" }).click();
  const sheet = page.getByRole("dialog", { name: "Pinned: Goblin Warrior" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toBeHidden();

  await page.getByRole("button", { name: "Popover" }).click();
  await page.getByRole("dialog", { name: "Quick roll" }).getByRole("button", { name: "Roll d20" }).click();
  await expect(page.getByRole("dialog", { name: "Quick roll" })).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Rolled 14" })).toBeVisible();

  const agenda = page.getByRole("tab", { name: "Agenda" });
  await agenda.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Combat" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Round 2. Rook's turn.")).toBeVisible();
  await page.keyboard.press("End");
  await expect(page.getByText("Party agreed to work for Ysolde.")).toBeVisible();
});
