import { expect, test, type Page } from "@playwright/test";

// Ids the stand-in Supabase hands out (scripts/perf/fake-supabase.mjs).
const W = "11111111-1111-4111-8111-111111111111";
const C = "22222222-2222-4222-8222-222222222222";
const FAKE = "http://127.0.0.1:54399";

test.beforeEach(async ({ context, baseURL }) => {
  const session = await fetch(`${FAKE}/__session`).then((r) => r.json());
  const value = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
  await context.addCookies([{ name: "sb-127-auth-token", value, url: baseURL! }]);
});

// Every sidebar item, where it should land, and the heading that proves the page changed.
const ITEMS: { label: string; path: RegExp; heading?: RegExp }[] = [
  { label: "Wiki", path: new RegExp(`^/w/${W}/lore$`), heading: /^Wiki$/ },
  { label: "Inbox", path: new RegExp(`^/w/${W}/inbox$`), heading: /^Inbox$/ },
  { label: "Prep", path: new RegExp(`^/w/${W}/c/${C}$`), heading: /Sample campaigns/ },
  { label: "Story", path: new RegExp(`^/w/${W}/c/${C}/story$`), heading: /^Story$/ },
    // The cockpit has no h1; the cockpit itself showing proves it opened.
  { label: "Run", path: new RegExp(`^/w/${W}/c/${C}/s/[^/]+/run$`) },
  { label: "After", path: new RegExp(`^/w/${W}/c/${C}/remember$`), heading: /^After$/ },
  { label: "Maps", path: new RegExp(`^/w/${W}/maps$`), heading: /^Maps$/ },
  { label: "Assets", path: new RegExp(`^/w/${W}/assets$`), heading: /^Assets$/ },
  { label: "Players", path: new RegExp(`^/w/${W}/c/${C}/players$`), heading: /^Players$/ },
  { label: "Workshop", path: new RegExp(`^/w/${W}/build$`) , heading: /^Workshop$/ },
];

const nav = (page: Page) => page.locator('nav[aria-label="Areas"]').locator("visible=true");

/** Open an area: straight from the bar, or on phones through More when it lives in the sheet. */
const phone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 640;
const inBar = (page: Page, label: string) => !phone(page) || ["Home", "Prep", "Run", "Wiki"].includes(label);

async function openArea(page: Page, label: string) {
  if (inBar(page, label)) return nav(page).getByRole("link", { name: label, exact: true }).click();
  await nav(page).getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("dialog", { name: "More areas" }).getByRole("link", { name: label, exact: true }).click();
}

/** The current area is marked in the bar, or (phones) on More plus inside the sheet. */
async function expectCurrent(page: Page, label: string) {
  // "true" when the rail also lists the area's pages and one of them carries "page".
  if (inBar(page, label)) return expect(nav(page).getByRole("link", { name: label, exact: true })).toHaveAttribute("aria-current", /^(page|true)$/);
  await expect(nav(page).getByRole("button", { name: "More", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("dialog", { name: "More areas", includeHidden: true }).getByRole("link", { name: label, exact: true, includeHidden: true })).toHaveAttribute("aria-current", "page");
}

for (const start of [
  { name: "a world page with no campaign picked", url: `/w/${W}/lore` },
  { name: "a campaign page", url: `/w/${W}/c/${C}` },
]) {
  test(`every sidebar item opens its page, starting from ${start.name}`, async ({ page }) => {
    await page.goto(start.url);
    await expect(nav(page)).toBeVisible();
    for (const item of ITEMS) {
      await openArea(page, item.label);
      await expect(page).toHaveURL((u) => item.path.test(u.pathname));
      // The tabs stay on screen and mark the new page as current.
      await expectCurrent(page, item.label);
      if (item.heading) await expect(page.getByRole("heading", { level: 1 }).locator("visible=true").first()).toHaveText(item.heading);
      else await expect(page.getByTestId("cockpit")).toBeVisible();
    }
  });
}

test("Books and rules (the Library) opens beside the sidebar and the tabs lead back into the world", async ({ page }) => {
  await page.goto("/library");
  await expect(page).toHaveURL(/\/library$/);
  await expect(nav(page)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Books and rules" })).toBeVisible();
  await openArea(page, "Story");
  await expect(page).toHaveURL(new RegExp(`/w/${W}/c/${C}/story$`));
});

test("opening the Library directly still shows the sidebar, with Wiki lit", async ({ page }) => {
  await page.goto("/library");
  await expect(nav(page)).toBeVisible();
  await expectCurrent(page, "Wiki");
});
