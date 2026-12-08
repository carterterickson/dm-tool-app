import { expect, test } from "@playwright/test";

// Carter's picks on #400: a block runs like a scene. Map on top, read-aloud under it, then section
// tabs; each section says what the players see and has cards for its NPCs and objects. Prep's
// "Sections and map" part edits it, and the map is edited by dragging.
test("Run shows the map, read-aloud and sections; spots and tabs switch sections", async ({ page }) => {
  await page.goto("/worlds");
  await page.getByRole("button", { name: /Load sample world|Reset sample world/ }).click();
  await page.waitForURL(/\/w\/[^/]+\/c\//, { timeout: 60_000 });

  await page.goto("/sample/s/4/run");
  const card = page.getByRole("article", { name: "Block in play" });
  const map = card.getByRole("figure", { name: "Area map" });
  await expect(map).toBeVisible();
  // Things are drawn, not labeled: no text on the map but the section numbers.
  expect((await map.locator("text").allTextContents()).filter((t) => !/^[0-9A-Z]$/.test(t))).toEqual([]);
  await expect(map.locator('[data-kind="stall"]')).toHaveCount(2);

  // The read-aloud sits under the map.
  const readAloud = card.getByRole("region", { name: "Read aloud" });
  await expect
    .poll(() =>
      readAloud.evaluate((el) => {
        const m = el.parentElement!.querySelector("figure")!.getBoundingClientRect();
        return el.getBoundingClientRect().top >= m.bottom - 1 && Math.abs(el.getBoundingClientRect().left - m.left) < 2;
      }),
    )
    .toBe(true);

  const tabs = card.getByRole("tablist", { name: "Sections" });
  await expect(tabs.getByRole("tab")).toHaveCount(3);
  const panel = card.getByRole("tabpanel");
  await expect(panel).toContainText("Wet planks run out into the fog");

  // A spot on the map opens its section.
  await map.getByRole("button", { name: "Section 2: Pell's eel stall" }).click();
  await expect(tabs.getByRole("tab", { selected: true })).toHaveAttribute("title", "Pell's eel stall");
  const pell = panel.getByRole("listitem").filter({ hasText: "Old Pell" });
  await expect(pell).toContainText("Wheezy");
  await expect(pell).toContainText("Buy an eel or move along, lad.");
  await expect(pell).toContainText("DM only:");
  // What the players see never holds the DM-only text.
  await expect(panel.locator("p.font-display")).not.toContainText("Fenmoor livery row out");

  await tabs.getByRole("tab").nth(2).click();
  await expect(panel).toContainText("Hask and Morrow");
});

test("Prep's Sections and map part edits sections and moves things on the map", async ({ page, isMobile }) => {
  await page.goto("/worlds");
  await page.getByRole("button", { name: /Load sample world|Reset sample world/ }).click();
  await page.waitForURL(/\/w\/[^/]+\/c\//, { timeout: 60_000 });

  await page.goto("/sample/s/4#step=deepen");
  const part = page.getByLabel("Part", { exact: true });
  await part.selectOption(await part.locator("option", { hasText: "Sections and map" }).getAttribute("value"));
  const editor = page.getByRole("region", { name: "Map editor" });
  await expect(editor).toBeVisible();

  // Add a tree, then nudge it with the arrow keys.
  await editor.getByLabel("Add to the map").selectOption("tree");
  const tree = editor.locator('[data-kind="tree"]').last();
  const before = await tree.boundingBox();
  await editor.getByLabel(/^Map\. Drag anything/).focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
  const after = await tree.boundingBox();
  expect(after!.x).toBeGreaterThan(before!.x + 5);

  if (!isMobile) {
    // Drag spot 1 somewhere else.
    const spot = editor.locator("g", { has: page.locator("title", { hasText: /^1\. / }) }).first();
    const a = (await spot.boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + 120, a.y - 40, { steps: 6 });
    await page.mouse.up();
    const b = (await spot.boundingBox())!;
    expect(b.x).toBeGreaterThan(a.x + 60);
  }

  // Add an NPC to section 1 and say what they're like.
  const sections = page.getByRole("region", { name: "Sections" });
  await sections.getByRole("button", { name: "+ Add an NPC or object" }).click();
  const thing = sections.getByRole("group").last();
  await thing.getByLabel("Name").fill("Mara Vey");
  await thing.getByText("Who they are, as the players see them").locator("..").locator("textarea").fill("A harbourmaster with ink on her cuffs.");
  await thing.getByText("Lines, one per line").locator("..").locator("textarea").fill("You're blocking my pier.");
  await thing.getByText("Show on the map").click();
  await page.getByRole("button", { name: "Next: Look closer →" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  // Run shows the new card in section 1.
  await page.goto("/sample/s/4/run");
  const panel = page.getByRole("article", { name: "Block in play" }).getByRole("tabpanel");
  const mara = panel.getByRole("listitem").filter({ hasText: "Mara Vey" });
  await expect(mara).toContainText("You're blocking my pier.");
  await expect(mara.getByRole("button", { name: "Mara Vey" })).toBeVisible();
});
