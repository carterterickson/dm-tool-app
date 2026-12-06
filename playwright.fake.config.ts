import { defineConfig, devices } from "@playwright/test";

/**
 * Signed-in app tests against a stand-in Supabase (scripts/perf/fake-supabase.mjs), so they
 * run anywhere without real credentials. Rebuilds .next with the stand-in URL.
 * Run: pnpm test:e2e:fake
 */
const port = 3200;
const fake = 54399;
const fakeGitHub = 54398;
// The stand-in user (perf@dmtool.test) is the reviewer, so the note box and Review list show.
const env = `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:${fake} NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fake-publishable-key GITHUB_API_URL=http://127.0.0.1:${fakeGitHub} GITHUB_REVIEW_TOKEN=fake-github-token REVIEW_ADMINS=perf@dmtool.test`;

export default defineConfig({
  testDir: "tests/e2e-fake",
  // One stand-in GitHub and Supabase serve every test, so run one test at a time.
  workers: 1,
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "off",
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "laptop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["iPhone 15"], browserName: "chromium" } },
  ],
  webServer: [
    { command: `PORT=${fake} LATENCY_MS=5 node scripts/perf/fake-supabase.mjs`, port: fake, reuseExistingServer: false },
    { command: `PORT=${fakeGitHub} node scripts/perf/fake-github.mjs`, port: fakeGitHub, reuseExistingServer: false },
    { command: `${env} pnpm build && ${env} pnpm start -p ${port}`, port, reuseExistingServer: false, timeout: 240_000 },
  ],
});
