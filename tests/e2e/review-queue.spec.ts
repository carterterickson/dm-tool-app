import { expect, test } from "@playwright/test";

test("answers a queued entry's questions by tapping and typing", async ({
  page,
}, info) => {
  await page.goto("/dev/queue");
  const ember = page.getByRole("article", { name: "Ember Lance" });
  const save = ember.getByRole("button", {
    name: /questions? left|Save to Books and rules/,
  });
  await expect(ember).toContainText(
    'Range reads "60 feet"; the SRD 5.2.1 prints "90 feet".',
  );
  await expect(save).toBeDisabled();
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({
      path: `test-results/review-queue-${info.project.name}-${scheme}.png`,
      fullPage: true,
    });
  }
  await page.emulateMedia({ colorScheme: "light" });
  // A disagreement is a tap on the value the page shows.
  await ember.getByRole("button", { name: "90 feet (the SRD 5.2.1)" }).click();
  await expect(ember).not.toContainText('Range reads "60 feet"');
  await ember.getByRole("button", { name: "Use the SRD 5.2.1's text" }).click();
  await expect(save).toHaveText("Save to Books and rules");
  await expect(save).toBeEnabled();

  // A value nobody could read is typed over the best guess.
  const needle = page.getByRole("article", { name: "Frost Needle" });
  await expect(needle).toContainText('"3:0" should be a die');
  await needle.getByRole("button", { name: "Fix it in the read text" }).click();
  const text = needle.getByLabel("Text as read");
  await text.fill((await text.inputValue()).replace("3:0", "3d6"));
  await expect(
    needle.getByRole("button", { name: "Save to Books and rules" }),
  ).toBeEnabled();
});
