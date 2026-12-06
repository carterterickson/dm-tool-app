import { expect, test } from "@playwright/test";
import { hasTestUser, signIn } from "./auth";

test.skip(!hasTestUser, "needs E2E_EMAIL and E2E_PASSWORD");

test("DM creates a world and a campaign, switches to it, then archives the world", async ({
  page,
  context,
  baseURL,
}, testInfo) => {
  await signIn(context, baseURL!);
  const worldName = `E2E World ${testInfo.project.name} ${Date.now()}`;

  await page.goto("/");
  await expect(page).toHaveURL(/\/worlds$/);

  await page.getByLabel("New world name").fill(worldName);
  await page.getByRole("button", { name: "Add world" }).click();
  await page.getByRole("link", { name: new RegExp(worldName) }).click();
  await expect(page.getByRole("heading", { name: worldName })).toBeVisible();

  // Add campaign goes straight into setup; the name step comes near the end (note on #232).
  const worldUrl = page.url();
  const add = page.getByRole("button", { name: "Add campaign" });
  // It looks clickable (note on #249).
  expect(await add.evaluate((el) => getComputedStyle(el).cursor)).toBe("pointer");
  await add.click();
  await expect(page).toHaveURL(/\/c\/[^/]+\/setup$/);
  // On a laptop all eight steps fit on one line, no sideways scroll (note on #249).
  const steps = page.getByRole("navigation", { name: "Setup steps" });
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    expect(await steps.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
  }
  // A brand-new campaign has no session: Run says so and offers one, instead of bouncing to Home (#255).
  const setupUrl = page.url();
  await page.goto(setupUrl.replace(/\/setup$/, "/run"));
  await expect(page.getByText("No session to run yet")).toBeVisible();
  await expect(page).toHaveURL(/\/run$/);
  await page.goto(setupUrl);
  await page.getByRole("button", { name: /Name it/ }).click();
  await page.getByLabel("Campaign name").fill("Season One");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("button", { name: /✓\s*Name it/ })).toBeVisible();
  await page.goto(worldUrl);
  // The whole card opens the campaign.
  await expect(page.getByRole("link", { name: "Season One" })).toBeVisible();

  await page.getByLabel("Campaign").selectOption({ label: "Season One" });
  await expect(page.getByRole("heading", { name: "Season One" })).toBeVisible();

  await page.getByRole("link", { name: worldName }).click();
  await page.getByRole("main").getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Archive world" }).click();
  await page.goto("/worlds");
  await expect(
    page.getByRole("link", { name: new RegExp(worldName) }),
  ).toHaveCount(0);
});
