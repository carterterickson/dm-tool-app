import { expect, test } from "@playwright/test";

test("home page loads", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("DM Tool");
  await expect(page.getByRole("heading", { name: "DM Tool" })).toBeVisible();
});

test("private pages send signed-out visitors to sign in", async ({ page }) => {
  await page.goto("/worlds");
  await expect(page).toHaveURL(/\/login\?next=%2Fworlds/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("sign-in form rejects a bad email", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("not-an-email@x");
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "valid email" }),
  ).toBeVisible();
});

test("privacy page is open to signed-out visitors", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { name: "Privacy" })).toBeVisible();
});
