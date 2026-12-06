import { expect, test } from "@playwright/test";

test("unlinked mentions list notes that name the entity and link them all", async ({ page }) => {
  await page.goto("/dev/m1/entity");
  const panel = page.getByRole("region", { name: /Unlinked mentions/ });
  await expect(panel).toContainText("Unlinked mentions (2)");
  await expect(panel).toContainText("The Grey Lady keeps our second ledger.");
  await expect(panel.getByRole("link", { name: /The Tide Guild/ })).toContainText("(DM notes)");
  await expect(async () => {
    await panel.getByRole("button", { name: "Link all" }).click({ timeout: 1000 });
    await expect(page.getByRole("status").filter({ hasText: "Linked 3 mentions of Ysolde Varn." })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(panel.getByRole("listitem")).toHaveCount(0);
});
