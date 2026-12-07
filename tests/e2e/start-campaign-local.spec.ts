import { expect, test } from "@playwright/test";

/**
 * Start a campaign against the no-sign-in local app (real Postgres rules). Checks the review fixes:
 * the schedule and pitch reach the campaign guide, and "Just me" after planning the first meeting
 * makes a real Session 1 instead of reusing Session zero.
 */
test.skip(!process.env.LOCAL_E2E, "needs the local app on port 3100 (LOCAL_E2E=1)");

test("Start a campaign: schedule and pitch reach the guide; Just me skips the setup meeting", async ({ page }, info) => {
  const name = `Salt road ${info.project.name} ${Date.now()}`;
  await page.goto("/worlds");
  await expect(page.getByRole("button", { name: /(Load|Reset) sample world/ })).toBeVisible();
  const sample = page.getByRole("link", { name: /Sample: The Saltmarch/ }).first();
  if (await sample.count()) await sample.click();
  else await page.getByRole("button", { name: "Load sample world" }).click();
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}/);
  const world = page.url().match(/\/w\/[0-9a-f-]{36}/)![0];

  await page.goto(`${world}/start`);
  await page.getByLabel("Campaign name").fill(name);
  await page.getByLabel("Day").selectOption("Fridays");
  await page.getByLabel("Start time").fill("19:00");
  await page.getByLabel("How often").selectOption("biweekly");
  await page.getByRole("button", { name: "Start the campaign" }).click();
  await expect(page).toHaveURL(/\/c\/[0-9a-f-]{36}\/start/);
  const camp = page.url().replace(/\/start.*$/, "");

  // With my players: plan the first meeting (Session zero).
  await page.getByRole("button", { name: "Add to my sessions" }).click();
  await expect(page.getByTestId("meeting-planned")).toContainText("Session zero");

  // Then switch to Just me: pitch, then session 1.
  await page.getByRole("button", { name: "Switch to just me" }).click();
  await page.locator("#start-pitch-text").fill("Smugglers versus the salt guild.");
  await page.getByRole("button", { name: "Save pitch" }).click();
  await page.waitForLoadState("networkidle");
  await page.locator("#start-situation").fill("The ferry sinks.");
  await page.getByRole("button", { name: /Make session 1 and prep it|Add it and open session prep/ }).click();
  await expect(page).toHaveURL(/\/s\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { level: 1 })).not.toContainText("Session zero");
  await expect(page.getByText("The ferry sinks.").first()).toBeVisible();

  // The session-zero guide shows the schedule and pitch from housekeeping.
  await page.goto(`${camp}/zero`);
  await expect(page.getByPlaceholder("Every other Friday, 6–10 pm")).toHaveValue("Fridays at 7:00 PM, every other week");
  await expect(page.getByPlaceholder("A fog-bound harbor town where every debt comes due")).toHaveValue("Smugglers versus the salt guild.");

  // The players' guide reads the guide entry itself: pitch and schedule are both there.
  await page.goto(`/play/${camp.match(/\/c\/([0-9a-f-]{36})/)![1]}/guide`);
  await expect(page.getByText("Smugglers versus the salt guild.").first()).toBeVisible();
  await expect(page.getByText("Fridays at 7:00 PM, every other week").first()).toBeVisible();
});
