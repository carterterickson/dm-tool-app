// Times tab switches on a throttled phone against `next start` + fake-supabase.
// Usage: node scripts/perf/switch-timing.mjs [baseUrl] [rounds]
import { chromium, devices } from "@playwright/test";

const BASE = process.argv[2] ?? "http://127.0.0.1:3100";
const ROUNDS = Number(process.argv[3] ?? 3);
const FAKE = process.env.FAKE_URL ?? "http://127.0.0.1:54399";
const W = "11111111-1111-4111-8111-111111111111";
const C = "22222222-2222-4222-8222-222222222222";
const TABS = (process.env.TABS ?? "Story,World,Remember,Run,Players,Prep,Lore,Inbox,Maps,Assets").split(",");

const session = await fetch(`${FAKE}/__session`).then((r) => r.json());
const cookie = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");

const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
const ctx = await browser.newContext({ ...devices["iPhone 13"], deviceScaleFactor: 1 });
await ctx.addCookies([{ name: "sb-127-auth-token", value: cookie, url: BASE }]);
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send("Network.enable");
// Slow 4G, as Lighthouse uses for mobile: 150 ms RTT, 1.6 Mbps down, 750 Kbps up, 4x CPU slowdown.
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 });
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

const errors = [];
page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));

const results = {};
for (let round = 0; round < ROUNDS; round++) {
  // Campaign tabs (Prep, Story, Run) need a campaign picked, so each round starts there.
  await page.goto(`${BASE}/w/${W}/c/${C}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500); // let viewport prefetches settle, as a person reading the page would
  for (const tab of TABS) {
    await fetch(`${FAKE}/__reset`);
    await page.evaluate(() => {
      window.__navGone = false;
      window.__firstChange = 0;
      window.__t0 = performance.now();
      document.addEventListener("click", () => (window.__t0 = performance.now()), { capture: true, once: true });
      const vis = (el) => el && el.getClientRects().length > 0;
      const main = () => [...document.querySelectorAll("main")].filter(vis).map((m) => m.innerText).join("|");
      const before = main();
      window.__obs?.disconnect();
      window.__obs = new MutationObserver(() => {
        if (![...document.querySelectorAll('nav[aria-label="Areas"]')].some(vis)) window.__navGone = true;
        if (!window.__firstChange && main() !== before) window.__firstChange = performance.now() - window.__t0;
      });
      window.__obs.observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    const link = page.locator('nav[aria-label="Areas"] a', { hasText: new RegExp(`^${tab}$`) }).locator("visible=true");
    const href = await link.getAttribute("href");
    const start = Date.now();
    await link.click({ noWaitAfter: true });
    // Optional: what the phone shows 150 ms after the tap, first round only.
    if (process.env.SHOT_DIR && round === 0) {
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${process.env.SHOT_DIR}/${tab.toLowerCase()}-150ms.png` });
    }
    await page.waitForFunction(
      (h) => {
        // Arrived: on the new path (Run redirects into the session), shell showing, no loading fallback left.
        const p = location.pathname;
        const there = p === h || (h.endsWith("/run") && p.startsWith(h.slice(0, -4)) && /\/s\/[^/]+\/run$/.test(p));
        // Page text only: the top bar and tabs don't count as the page having arrived.
        let text = document.body.innerText;
        for (const el of document.querySelectorAll('header, nav[aria-label="Areas"]')) text = text.replace(el.innerText, "");
        // A Suspense fallback is a short line of its own, like "Loading lore…".
        const waiting = text.split("\n").some((l) => /^(Loading|Opening the cockpit)[^…]{0,30}…$/.test(l.trim()));
        return there && text.trim().length > 10 && !waiting;
      },
      href, { polling: 30, timeout: 30000 },
    ).catch(async (e) => {
      console.error("stuck on", tab, href, page.url(), JSON.stringify((await page.locator("body").innerText()).match(/.{0,60}(Loading|Opening).{0,40}/s)?.[0] ?? "no fallback text"), await page.evaluate(() => { let t = document.body.innerText; for (const el of document.querySelectorAll('header, nav[aria-label="Areas"]')) t = t.replace(el.innerText, ""); return [location.pathname, t.trim().length, t.slice(0, 200)]; }));
      throw e;
    });
    const done = Date.now() - start;
    const m = await page.evaluate(() => ({ navGone: window.__navGone, firstChange: Math.round(window.__firstChange) }));
    await page.waitForTimeout(800); // let trailing prefetches finish so they don't count against the next switch
    const calls = await fetch(`${FAKE}/__stats`).then((r) => r.json());
    (results[tab] ??= []).push({ done, ...m, supabaseCalls: calls.length, authCalls: calls.filter((c) => c.path === "/auth/v1/user").length });
  }
}
await browser.close();

const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const rows = Object.entries(results).map(([tab, rs]) => ({
  tab,
  "done ms (median)": med(rs.map((r) => r.done)),
  "first change ms": med(rs.map((r) => r.firstChange)),
  "nav vanished": rs.some((r) => r.navGone) ? "yes" : "no",
  "supabase calls": med(rs.map((r) => r.supabaseCalls)),
  "auth/user calls": med(rs.map((r) => r.authCalls)),
}));
console.table(rows);
console.log(JSON.stringify({ rows, errors: [...new Set(errors)] }));
