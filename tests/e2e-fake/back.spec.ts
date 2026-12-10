import { expect, test, type Page } from "@playwright/test";

/**
 * "← Back" returns to the screen you were just on, wherever you came from (Carter, Dec 3).
 * "↑ Lore" stays as the separate one-step-up link. With no earlier screen, Back goes up.
 */
const W = "11111111-1111-4111-8111-111111111111";
const C = "22222222-2222-4222-8222-222222222222";
const FAKE = "http://127.0.0.1:54399";

test.beforeEach(async ({ context, baseURL }) => {
  const session = await fetch(`${FAKE}/__session`).then((r) => r.json());
  const value = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
  await context.addCookies([{ name: "sb-127-auth-token", value, url: baseURL! }]);
});

const backBtn = (page: Page) => page.getByTestId("history-back").locator("visible=true");
const path = (page: Page) => new URL(page.url()).pathname;

async function back(page: Page) {
  await expect(backBtn(page)).toHaveAttribute("data-mode", "history");
  await backBtn(page).click();
}

test("Back retraces tab hops in order, across sections", async ({ page }) => {
  const stops = [`/w/${W}/maps`, `/library`, `/w/${W}/c/${C}/story`, `/w/${W}/lore/new`, `/w/${W}/c/${C}/remember`];
  await page.goto(`/w/${W}/lore`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const s of stops) {
    await page.goto(s);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  }
  // Remember → Lore/new → Story → Library → Maps → Lore: each Back lands on the screen before.
  for (const expected of [...stops.slice(0, -1)].reverse().concat(`/w/${W}/lore`)) {
    await back(page);
    await expect(page).toHaveURL((u) => u.pathname === expected);
  }
});

test("Back after a sidebar click goes to the page you clicked from, not its parent", async ({ page, isMobile }) => {
  test.skip(isMobile, "Story and Maps sit in the phone's More sheet; the URL sequence test covers phones.");
  // A lore sub-page whose parent (Lore) differs from where we came from (Story).
  await page.goto(`/w/${W}/c/${C}/story`);
  await page.goto(`/w/${W}/lore/new`);
  // The Add page has no Up link now; its first question proves it loaded.
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await back(page);
  await expect(page).toHaveURL((u) => u.pathname === `/w/${W}/c/${C}/story`);

  // Clicking through the sidebar, then Back, twice.
  const nav = page.locator('nav[aria-label="Areas"]').locator("visible=true");
  await nav.getByRole("link", { name: "Maps", exact: true }).click();
  await expect(page).toHaveURL(/\/maps$/);
  // Books and rules sits under Wiki in the sidebar now.
  await nav.getByRole("link", { name: "Wiki", exact: true }).click();
  await expect(page).toHaveURL(/\/lore$/);
  await nav.getByRole("list", { name: "Wiki pages" }).getByRole("link", { name: "Books and rules", exact: true }).click();
  await expect(page).toHaveURL(/\/library$/);
  await back(page);
  await expect(page).toHaveURL(/\/lore$/);
  await back(page);
  await expect(page).toHaveURL(/\/maps$/);
  await back(page);
  await expect(page).toHaveURL((u) => u.pathname === `/w/${W}/c/${C}/story`);
});

test("a Ctrl+K jump can be undone with Back", async ({ page, isMobile }) => {
  test.skip(isMobile, "Ctrl+K is a keyboard shortcut.");
  await page.goto(`/w/${W}/c/${C}/story`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const box = page.getByRole("dialog", { name: "Search and commands" });
  // The shortcut only works once the page has hydrated: press until the box opens.
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(box).toBeVisible({ timeout: 1000 });
  }).toPass();
  await box.getByRole("combobox").or(box.getByRole("textbox")).first().fill("Sample");
  await box.getByRole("option").first().click();
  await expect(page).not.toHaveURL((u) => u.pathname === `/w/${W}/c/${C}/story`);
  await back(page);
  await expect(page).toHaveURL((u) => u.pathname === `/w/${W}/c/${C}/story`);
});

test("with no earlier screen (a shared link), Back goes up to the parent page", async ({ page }) => {
  await page.goto(`/w/${W}/lore/new`);
  await expect(backBtn(page)).toHaveAttribute("data-mode", "up");
  await backBtn(page).click();
  await expect(page).toHaveURL((u) => u.pathname === `/w/${W}/lore`);
  // Now there is an earlier screen: Back returns to the new-entry page.
  await back(page);
  await expect(page).toHaveURL((u) => u.pathname === `/w/${W}/lore/new`);
});

test("a tab page opened fresh has no Back (nowhere to go)", async ({ page }) => {
  await page.goto(`/w/${W}/lore`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForTimeout(400);
  await expect(backBtn(page)).toHaveCount(0);
});

test("the browser's own Back closes Run's viewer and keeps you on Run", async ({ page }) => {
  await page.goto(`/w/${W}/c/${C}/story`);
  await page.goto(`/w/${W}/c/${C}`);
  // Prep's Run button lands on the cockpit.
  const nav = page.locator('nav[aria-label="Areas"]').locator("visible=true");
  await nav.getByRole("link", { name: "Run", exact: true }).click();
  const cockpit = page.getByTestId("cockpit");
  await expect(cockpit).toBeVisible();
  const runPath = path(page);

  // Open something from Run: it shows in the viewer and the address says so.
  const link = cockpit.locator('a[href^="/w/"]:not([data-leave-run]):visible').first();
  await link.click();
  const viewer = page.getByRole("dialog").filter({ has: page.locator("iframe") });
  await expect(viewer).toBeVisible();
  await expect(page).toHaveURL(/[?&]view=/);

  // Browser Back closes it and leaves you on Run.
  await page.goBack();
  await expect(viewer).toBeHidden();
  expect(path(page)).toBe(runPath);
  await expect(cockpit).toBeVisible();

  // Open again and close with the viewer's own button: Run, and Back from Run goes where you were before Run.
  await link.click();
  await expect(viewer).toBeVisible();
  await viewer.getByRole("button", { name: "Back to Run", exact: true }).click();
  await expect(viewer).toBeHidden();
  await expect(page).not.toHaveURL(/[?&]view=/);
  expect(path(page)).toBe(runPath);
  await back(page);
  await expect(page).toHaveURL((u) => u.pathname === `/w/${W}/c/${C}`);
});

test("Lore → an entry → Back lands on Lore, not the entry's type list (Carter, review #146)", async ({ page }) => {
  await page.goto(`/w/${W}/lore`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const entry = page.locator(`main a[href^="/w/${W}/lore/"]:not([href$="/new"]):not([href*="/graph"]):not([href*="/duplicates"]):visible`).first();
  await entry.click();
  await expect(page).toHaveURL(new RegExp(`/w/${W}/lore/[0-9a-f-]{36}$`));
  // Back goes where you were: Lore (the "↑ Places" link is the separate way up).
  // The stand-in data can't fill an entry page, so this checks Back only.
  await back(page);
  await expect(page).toHaveURL((u) => u.pathname === `/w/${W}/lore`);
});

test("after two pages open in Run's viewer and Back steps to the first, closing still lands on Run", async ({ page }) => {
  await page.goto(`/w/${W}/c/${C}`);
  const nav = page.locator('nav[aria-label="Areas"]').locator("visible=true");
  await nav.getByRole("link", { name: "Run", exact: true }).click();
  const cockpit = page.getByTestId("cockpit");
  await expect(cockpit).toBeVisible();
  const runPath = path(page);
  const viewer = page.getByRole("dialog").filter({ has: page.locator("iframe") });
  // What a Ctrl+K pick sends: Run keeps the page and opens it in the viewer.
  const openInRun = (href: string) =>
    page.evaluate((h) => window.dispatchEvent(new CustomEvent("dmtool:navigate", { detail: { href: h }, cancelable: true })), href);
  await expect(async () => {
    await openInRun(`/w/${W}/lore`);
    await expect(viewer).toBeVisible({ timeout: 1000 });
  }).toPass();
  await openInRun(`/w/${W}/maps`);
  await expect(page).toHaveURL(/view=%2Fw%2F.*%2Fmaps/);
  await page.goBack();
  await expect(page).toHaveURL(/view=%2Fw%2F.*%2Flore/);
  await viewer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(viewer).toBeHidden();
  await expect(page).not.toHaveURL(/[?&]view=/);
  expect(path(page)).toBe(runPath);
  await expect(cockpit).toBeVisible();
});

test("browsers without the Navigation API: Back hides again once you're back at the first screen", async ({ page, isMobile }) => {
  test.skip(isMobile, "Uses the laptop sidebar.");
  await page.addInitScript(() => Object.defineProperty(window, "navigation", { value: undefined, configurable: true }));
  await page.goto(`/w/${W}/lore`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.locator('nav[aria-label="Areas"]').locator("visible=true").getByRole("link", { name: "Maps", exact: true }).click();
  await expect(page).toHaveURL(/\/maps$/);
  await back(page);
  await expect(page).toHaveURL((u) => u.pathname === `/w/${W}/lore`);
  await page.waitForTimeout(400);
  await expect(backBtn(page)).toHaveCount(0);
});
