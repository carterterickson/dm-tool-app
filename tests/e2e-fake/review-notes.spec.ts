import { expect, test } from "@playwright/test";

// The reviewer's note box and Review list, against stand-in Supabase and GitHub
// (scripts/perf/fake-supabase.mjs, scripts/perf/fake-github.mjs).
const W = "11111111-1111-4111-8111-111111111111";
const FAKE = "http://127.0.0.1:54399";
const GH = "http://127.0.0.1:54398";

type GhState = { issues: { number: number; title: string; body: string; state: string; labels: { name: string }[] }[]; files: Record<string, string>; comments: { issue: number; body: string }[] };
const ghState = (): Promise<GhState> => fetch(`${GH}/__state`).then((r) => r.json());

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ context, baseURL }) => {
  await fetch(`${GH}/__reset`, { method: "POST" });
  const session = await fetch(`${FAKE}/__session`).then((r) => r.json());
  const value = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
  await context.addCookies([{ name: "sb-127-auth-token", value, url: baseURL! }]);
});

test("a note from any page becomes a GitHub issue with the page and a screenshot", async ({ page }) => {
  await page.goto(`/w/${W}/lore`);
  await page.getByRole("button", { name: "✎ Note" }).click();
  const box = page.getByRole("dialog", { name: "Note to Claude" });
  await expect(box.getByRole("img", { name: "Screenshot of this page" })).toBeVisible();
  await box.getByLabel("What should change?").fill("Lore filters wrap badly.\nPut them in one row.");
  await box.getByRole("button", { name: "Send note" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Sent as note #\d+/ })).toBeVisible();

  const gh = await ghState();
  const note = gh.issues.find((i) => i.labels.some((l) => l.name === "carter-note") && i.state === "open")!;
  expect(note.title).toBe("Lore filters wrap badly.");
  expect(note.body).toContain("Put them in one row.");
  expect(note.body).toContain(`/w/${W}/lore`);
  const shot = note.body.match(/!\[Screenshot\]\(https:\/\/github\.com\/carterterickson\/dm-tool\/blob\/claude\/review-shots\/(shots\/[^?]+)\?raw=true\)/)?.[1];
  expect(shot).toBeTruthy();
  // The picture is a real JPEG of the page.
  expect(Buffer.from(gh.files[shot!], "base64").subarray(0, 2).toString("hex")).toBe("ffd8");
});

test("the Review list shows waiting items with screenshots, and Approve and Needs changes write back", async ({ page }) => {
  await page.goto("/review");
  await expect(page.getByRole("heading", { level: 1, name: "Review" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Waiting (2)" })).toBeVisible();
  const map = page.getByRole("article", { name: "#94 Map toolbar redesign" });
  await expect(map.getByRole("img", { name: "Laptop dark" })).toBeVisible();
  await expect(map.getByRole("img", { name: "Laptop dark" })).toHaveJSProperty("naturalWidth", 2);

  // Needs changes wants a note.
  const check = page.getByRole("article", { name: "Relationships: add a link from an NPC page" });
  await check.getByRole("button", { name: "Needs changes" }).click();
  await expect(check.getByRole("alert")).toHaveText("Say what needs to change.");
  await check.getByRole("textbox").fill("The link only shows on the NPC page.");
  // One tap grabs the screen into the answer; no file picker, no "Try it" row.
  await expect(check.getByRole("navigation", { name: "Pages to try" })).toHaveCount(0);
  await expect(check.getByText("Try it:")).toHaveCount(0);
  await check.getByRole("button", { name: "Add a screenshot of this screen" }).click();
  await expect(check.getByRole("img", { name: "Attached screenshot 1" })).toBeVisible();
  await check.getByRole("button", { name: "Needs changes" }).click();
  await expect(page.getByRole("tab", { name: "Sent back (1)" })).toBeVisible();

  await map.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByRole("tab", { name: "Waiting (0)" })).toBeVisible();

  const gh = await ghState();
  const byNumber = (n: number) => gh.issues.find((i) => i.number === n)!;
  expect(byNumber(150).state).toBe("closed");
  expect(byNumber(150).labels.map((l) => l.name)).toContain("approved");
  expect(byNumber(94).labels.map((l) => l.name)).toContain("carter-approved");
  expect(byNumber(151).labels.map((l) => l.name)).toContain("needs-changes");
  const sentBack = gh.comments.find((c) => c.issue === 151)?.body ?? "";
  expect(sentBack).toContain("The link only shows on the NPC page.");
  const pic = sentBack.match(/!\[Screenshot 1\]\(https:\/\/github\.com\/carterterickson\/dm-tool\/blob\/claude\/review-shots\/(shots\/[^?]+)\?raw=true\)/)?.[1];
  expect(Buffer.from(gh.files[pic!], "base64").subarray(0, 2).toString("hex")).toBe("ffd8");
});

test("Skip sets a card aside with an optional reason, and Unskip brings it back", async ({ page }) => {
  await page.goto("/review");
  const check = page.getByRole("article", { name: "Relationships: add a link from an NPC page" });
  await check.getByRole("textbox").fill("Waiting on the Tripo fix.");
  await check.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Waiting (1)" })).toBeVisible();
  await page.getByRole("tab", { name: "Skipped (1)" }).click();
  const skipped = page.getByRole("article", { name: "Relationships: add a link from an NPC page" });
  await expect(skipped).toContainText("Skipped for now");
  let gh = await ghState();
  const card = () => gh.issues.find((i) => i.number === 151)!;
  expect(card().labels.map((l) => l.name)).toContain("skipped");
  expect(card().state).toBe("open");
  expect(gh.comments.find((c) => c.issue === 151)?.body).toContain("Waiting on the Tripo fix.");

  await skipped.getByRole("button", { name: "Unskip" }).click();
  await expect(page.getByRole("tab", { name: "Waiting (2)" })).toBeVisible();
  gh = await ghState();
  expect(card().labels.map((l) => l.name)).not.toContain("skipped");
});

test("My notes lists notes and whether they're done", async ({ page }) => {
  await page.goto("/review");
  await page.getByRole("tab", { name: /My notes/ }).click();
  await expect(page.getByRole("link", { name: "The quick-add box is too narrow" })).toBeVisible();
});

test("pages shown inside a frame (like Run's side panel) don't get their own note buttons", async ({ page }) => {
  await page.goto(`/w/${W}/lore`);
  await expect(page.getByRole("button", { name: "✎ Note" })).toBeVisible();
  await page.evaluate(() => {
    const f = document.createElement("iframe");
    f.src = location.pathname + "?embed=1";
    f.name = "inner";
    f.style.cssText = "width:600px;height:400px";
    document.body.prepend(f);
  });
  const inner = page.frameLocator('iframe[name="inner"]');
  await expect(inner.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(inner.getByRole("button", { name: "✎ Note" })).toHaveCount(0);
  await expect(inner.getByRole("button", { name: /Review list/ })).toHaveCount(0);
});

test("the Review panel floats over the app, opens an item's page and stays open with what was typed", async ({ page, isMobile }) => {
  await page.goto(`/w/${W}`);
  await page.getByRole("button", { name: "Review list, 2 waiting" }).click();
  const panel = page.getByRole("complementary", { name: "Review panel" });
  await expect(panel.getByRole("tab", { name: "Waiting (2)" })).toBeVisible();

  const item = panel.getByRole("article", { name: "Relationships: add a link from an NPC page" });
  // No sign-off line and no long URL on the card; no vertical scroll bar on the tab row.
  await expect(item).not.toContainText("Generated by");
  await expect(item).not.toContainText("https://");
  const tabs = panel.getByRole("tablist");
  expect(await tabs.evaluate((t) => t.scrollHeight - t.clientHeight)).toBe(0);
  await item.getByRole("textbox").fill("Half-written answer");
  // The word in the step is the link.
  await item.getByRole("link", { name: "Lore" }).click();
  await expect(page).toHaveURL(new RegExp(`/w/${W}/lore$`));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  if (isMobile) {
    // On phone the sheet shrinks to its header so the page shows; tap it to bring the list back.
    await expect(panel.getByRole("tab", { name: "Waiting (2)" })).toBeHidden();
    await panel.getByRole("button", { name: "Show the review list" }).click();
  } else {
    // On a laptop the page moves aside, so the panel covers none of it.
    const right = await page.getByRole("heading", { level: 1 }).evaluate((h) => h.getBoundingClientRect().right);
    const panelLeft = await panel.evaluate((p) => p.getBoundingClientRect().left);
    expect(right).toBeLessThanOrEqual(panelLeft);
  }
  await expect(item.getByRole("textbox")).toHaveValue("Half-written answer");

  // Answer from the panel while on the page.
  await item.getByRole("button", { name: "Needs changes" }).click();
  await expect(panel.getByRole("tab", { name: "Sent back (1)" })).toBeVisible();
  await expect(panel.getByText("1 waiting")).toBeVisible();
  expect((await ghState()).issues.find((i) => i.number === 151)!.labels.map((l) => l.name)).toContain("needs-changes");

  // Still open after a reload; closing it brings the Review button back.
  await page.reload();
  await expect(panel.getByRole("tab", { name: "Sent back (1)" })).toBeVisible();
  await panel.getByRole("button", { name: "Close the review panel" }).click();
  await expect(panel).toBeHidden();
  await expect(page.getByRole("button", { name: "Review list, 1 waiting" })).toBeVisible();
});

test("the panel's Note opens fast and takes typing, and the laptop panel resizes by dragging", async ({ page, isMobile }) => {
  await page.goto(`/w/${W}/lore`);
  await page.getByRole("button", { name: "Review list, 2 waiting" }).click();
  const panel = page.getByRole("complementary", { name: "Review panel" });
  await expect(panel.getByRole("img", { name: "Laptop dark" })).toBeVisible();

  // Was: the capture waited 30 s on lazy screenshots in the panel that never load.
  const t0 = Date.now();
  await panel.getByRole("button", { name: "✎ Note" }).click();
  const box = page.getByRole("dialog", { name: "Note to Claude" });
  await expect(box).toBeVisible({ timeout: 5000 });
  expect(Date.now() - t0).toBeLessThan(5000);
  await box.getByLabel("What should change?").pressSequentially("Typed in the panel");
  await expect(box.getByLabel("What should change?")).toHaveValue("Typed in the panel");
  await box.getByRole("button", { name: "Cancel" }).click();

  if (isMobile) return; // phone uses the bottom sheet, which doesn't resize sideways
  const edge = panel.getByRole("separator", { name: "Resize the review panel" });
  const before = (await panel.boundingBox())!;
  const handle = (await edge.boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + 200);
  await page.mouse.down();
  await page.mouse.move(handle.x - 200, handle.y + 200, { steps: 8 });
  await page.mouse.up();
  const after = (await panel.boundingBox())!;
  expect(Math.round(after.width - before.width)).toBeGreaterThanOrEqual(190);
  // The page moves aside by the new width, and the width is remembered.
  expect(await page.evaluate(() => parseFloat(getComputedStyle(document.body).paddingRight))).toBeCloseTo(after.width, -1);
  await page.reload();
  await expect.poll(async () => Math.round((await panel.boundingBox())!.width)).toBe(Math.round(after.width));
});
