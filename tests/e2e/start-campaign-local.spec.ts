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
  // A way out, and naming is optional (Carter, card #334).
  await expect(page.getByTestId("start-leave").filter({ visible: true })).toHaveAttribute("href", world);
  await expect(page.getByLabel(/Campaign name/)).toHaveAttribute("placeholder", "New Saltmarch campaign");
  await page.getByLabel("Day").selectOption("Fridays");
  await page.getByLabel("Start time").fill("19:00");
  await page.getByLabel("How often").selectOption("biweekly");
  await page.getByRole("button", { name: "Start the campaign" }).click();
  await expect(page).toHaveURL(/\/c\/[0-9a-f-]{36}\/start/);
  const camp = page.url().replace(/\/start.*$/, "");
  await expect(page.getByTestId("start-leave").filter({ visible: true })).toHaveAttribute("href", camp.replace(/^https?:\/\/[^/]+/, ""));

  // With my players: plan the first meeting (Session zero).
  await page.getByRole("button", { name: "Add to my sessions" }).click();
  await expect(page.getByTestId("meeting-planned")).toContainText("Session zero");

  // Then switch to Just me: pitch (saves itself), a random idea by vibe, then session 1.
  await page.getByRole("button", { name: "Switch to just me" }).click();
  await expect(page.getByRole("button", { name: "Save pitch" })).toHaveCount(0);
  const picker = page.getByTestId("idea-picker");
  await picker.getByRole("button", { name: /^Vibe:/ }).click();
  await picker.getByRole("option", { name: /^Horror/ }).click();
  await picker.getByRole("button", { name: /Random idea/ }).click();
  const idea = (await picker.getByTestId("idea-text").textContent())!.trim();
  await picker.getByRole("button", { name: "Use this" }).click();
  await expect(page.locator("#start-pitch-text")).toHaveValue(idea);
  await page.locator("#start-pitch-text").fill("Smugglers versus the salt guild.");
  await expect(page.getByTestId("start-pitch-status-state")).toHaveText("Saved");

  // The bug from card #334: the start situation must still be there when you come back.
  await page.locator("#start-situation").fill("The ferry sinks.");
  await expect(page.getByTestId("start-situation-status-state")).toHaveText("Saved");
  await page.reload();
  await page.waitForLoadState("networkidle"); // typing before hydration isn't what we're testing
  await expect(page.locator("#start-situation")).toHaveValue("The ferry sinks.");
  await expect(page.locator("#start-pitch-text")).toHaveValue("Smugglers versus the salt guild.");

  // Leaving right after typing (before the one-second pause) still saves.
  await page.locator("#start-pitch-text").fill("Smugglers versus the salt guild, fast.");
  await page.getByTestId("start-leave").filter({ visible: true }).click();
  await expect(page).not.toHaveURL(/\/start$/);
  await page.goto(`${camp}/start`);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("#start-pitch-text")).toHaveValue("Smugglers versus the salt guild, fast.");
  await page.locator("#start-pitch-text").fill("Smugglers versus the salt guild.");
  await expect(page.getByTestId("start-pitch-status-state")).toHaveText("Saved");

  // Name it later, on the same page.
  await page.locator("#start-name-text").fill(name);
  await expect(page.getByTestId("start-name-status-state")).toHaveText("Saved");

  await page.getByRole("button", { name: /Make session 1 and prep it|Add it and open session prep/ }).click();
  await expect(page).toHaveURL(/\/s\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { level: 1 })).not.toContainText("Session zero");
  await expect(page.getByText("The ferry sinks.").first()).toBeVisible();
  await page.goto(`${camp}/start`);
  await expect(page.locator("#start-situation")).toHaveValue("The ferry sinks.");
  await expect(page.locator("#start-name-text")).toHaveValue(name);

  // The session-zero guide shows the schedule and pitch from housekeeping.
  await page.goto(`${camp}/zero`);
  await expect(page.getByPlaceholder("Every other Friday, 6–10 pm")).toHaveValue("Fridays at 7:00 PM, every other week");
  await expect(page.getByPlaceholder("A fog-bound harbor town where every debt comes due")).toHaveValue("Smugglers versus the salt guild.");

  // The players' guide reads the guide entry itself: pitch and schedule are both there.
  await page.goto(`/play/${camp.match(/\/c\/([0-9a-f-]{36})/)![1]}/guide`);
  await expect(page.getByText("Smugglers versus the salt guild.").first()).toBeVisible();
  await expect(page.getByText("Fridays at 7:00 PM, every other week").first()).toBeVisible();
});
