import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Automated accessibility checks (T-14.03.01) and contrast in every theme (T-14.03.03).
// Serious and critical WCAG 2.x A/AA problems fail the run.

const PAGES = [
  "/login",
  "/guide",
  "/dev/m1/lore",
  "/dev/m1/entity",
  "/dev/m1/home",
  "/dev/m1/prep",
  "/dev/m1/cockpit",
  "/dev/m1/inbox",
  "/dev/m1/form",
  "/dev/m2/setup",
  "/dev/m2/debrief",
  "/dev/m2/recap",
  "/dev/m2/quiz",
  "/dev/m2/digest",
];

async function scan(page: import("@playwright/test").Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return r.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.nodes.length}): ${v.help}\n    ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join("\n    ")}`);
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme} mode`, () => {
    test.use({ colorScheme: scheme });
    for (const path of PAGES) {
      test(`no serious axe problems on ${path}`, async ({ page }) => {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        expect(await scan(page)).toEqual([]);
      });
    }
  });
}

for (const look of ["Dim", "High contrast"] as const) {
  test(`cockpit table mode ${look} keeps readable contrast`, async ({ page }) => {
    await page.goto("/dev/m1/cockpit");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Display settings").click();
    await page.getByRole("group", { name: "Table display" }).getByRole("button", { name: look }).click();
    expect(await scan(page)).toEqual([]);
  });
}
