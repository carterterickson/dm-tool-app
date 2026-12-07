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

  // Start a campaign: housekeeping first, then the path (Stage 9).
  const worldUrl = page.url();
  await page.getByRole("link", { name: "Start a campaign" }).click();
  await expect(page).toHaveURL(/\/start$/);
  await page.getByLabel("Campaign name").fill("Season One");
  await page.getByLabel("Day").selectOption("Fridays");
  await page.getByRole("radio", { name: "Just me" }).check();
  await page.getByRole("button", { name: "Start the campaign" }).click();
  await expect(page).toHaveURL(/\/c\/[^/]+\/start$/);
  await expect(page.getByTestId("start-schedule")).toContainText("Fridays");
  // A brand-new campaign has no session: Run says so and offers one, instead of bouncing to Home (#255).
  const startUrl = page.url();
  await page.goto(startUrl.replace(/\/start$/, "/run"));
  await expect(page.getByText("No session to run yet")).toBeVisible();
  await expect(page).toHaveURL(/\/run$/);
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
