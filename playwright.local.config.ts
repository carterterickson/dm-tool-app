import { defineConfig, devices } from "@playwright/test";

/**
 * Tests against the no-sign-in local app (`pnpm local`): real Postgres (PGlite) with every
 * migration and RLS policy, so server-side filtering is what gets tested.
 * Run: PORT=3300 pnpm local --no-open (or let this config start it), then
 * PW_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm exec playwright test -c playwright.local.config.ts
 */
const port = Number(process.env.PORT ?? 3300);

export default defineConfig({
  testDir: "tests/e2e-local",
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "off",
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "laptop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["iPhone 15"], browserName: "chromium" } },
  ],
  webServer: { command: `PORT=${port} node scripts/local/start.mjs --no-open`, port, reuseExistingServer: true, timeout: 600_000 },
});
