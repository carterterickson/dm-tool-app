import { expect, test } from "@playwright/test";

// Regression: the production CSS build once dropped every rule after the tag chips, so
// mention hover cards printed inline ("The Drowned EelPlaceThe Drowned Eel…").
test("agenda mentions print once; the hover card stays hidden until hover", async ({ page, isMobile }) => {
  await page.goto("/dev/m1/cockpit");
  await page.getByRole("navigation", { name: "Run screen panes" }).getByText("Agenda").click();
  const agenda = page.getByRole("region", { name: "Agenda" });
  // innerText skips display:none, so it is what the DM actually sees.
  const seen = await agenda.innerText();
  expect(seen).toContain("The Drowned Eel is ablaze");
  expect(seen).not.toContain("PlaceThe Drowned Eel");
  const card = agenda.locator(".mention-card").first();
  await expect(card).toBeHidden();
  if (!isMobile) {
    await agenda.locator(".mention").first().hover();
    await expect(card).toBeVisible();
  }
});
