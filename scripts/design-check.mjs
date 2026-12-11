#!/usr/bin/env node
/*
 * Design checker: measures real pages against the numbers in DESIGN.md.
 *
 *   PORT=3300 pnpm local --no-open        (then click "Load sample world" once)
 *   node scripts/design-check.mjs                     default pages, laptop + phone
 *   node scripts/design-check.mjs /worlds /guide      only these paths
 *   node scripts/design-check.mjs --routes r.json     a { name: path } file
 *   node scripts/design-check.mjs --strict            also fail on off-scale values
 *
 * Per page it prints: how many text sizes, corner sizes and card paddings are in use,
 * which ones are not in DESIGN.md, and how many pixels the page scrolls sideways.
 * It exits 1 when a page scrolls sideways (or, with --strict, has off-scale values).
 *
 * Env: BASE (default http://localhost:3300), PW_CHROMIUM_PATH (browser binary).
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";

const BASE = process.env.BASE || "http://localhost:3300";
const args = process.argv.slice(2);
const strict = args.includes("--strict");
const routesAt = args.indexOf("--routes");
const routesFile = routesAt >= 0 ? args[routesAt + 1] : null;
const paths = args.filter((a, i) => a.startsWith("/") && (routesAt < 0 || i !== routesAt + 1));

/* The scale, as written in DESIGN.md. Keep the two in step. */
const TEXT = [11, 13, 15, 17, 19, 22]; // px; page titles are fluid 36 to 52 and checked as a range
const TITLE = [36, 52];
const RADII = [0, 4, 10, 16, 22]; // px; anything 999 or over, or half the box, counts as a pill or circle
const CARD_PAD = [16, 20, 28]; // px ends of the fluid range; values between 20 and 28 pass

const SIZES = { laptop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };

async function defaultRoutes(page) {
  await page.goto(BASE + "/sample/c", { waitUntil: "networkidle" });
  const c = new URL(page.url()).pathname;
  if (!c.includes("/c/")) throw new Error('No sample world. Open /worlds and click "Load sample world" first.');
  const w = c.split("/c/")[0];
  const play = "/play/" + c.split("/c/")[1];
  return {
    worlds: "/worlds", campaign: c, prep: c + "/prep", "run-hub": c + "/run", story: c + "/story", players: c + "/players",
    wiki: w + "/lore", workshop: w + "/build", maps: w + "/maps", assets: w + "/assets", inbox: w + "/inbox", settings: w + "/settings",
    "player-home": play, "player-wiki": play + "/wiki",
  };
}

function measure({ TEXT, TITLE, RADII, CARD_PAD }) {
  const text = {}, radii = {}, pads = {};
  const near = (list, v) => list.some((x) => Math.abs(x - v) <= 0.6);
  for (const el of document.querySelectorAll("body *")) {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") continue;
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    if (el.closest("svg, [aria-hidden='true']")) continue;
    if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) {
      const k = parseFloat(cs.fontSize);
      text[k] = (text[k] || 0) + 1;
    }
    const r = parseFloat(cs.borderTopLeftRadius);
    if (r > 0) {
      const pill = r >= 999 || r >= Math.min(box.width, box.height) / 2 - 0.6 || cs.borderTopLeftRadius.includes("%");
      const k = pill ? "pill" : r;
      radii[k] = (radii[k] || 0) + 1;
    }
    const cls = typeof el.className === "string" ? el.className : "";
    if (/\brounded-(lg|xl)\b/.test(cls) && /\bbg-surface\b/.test(cls)) {
      const k = parseFloat(cs.paddingTop);
      pads[k] = (pads[k] || 0) + 1;
    }
  }
  const offText = Object.keys(text).map(Number).filter((v) => !near(TEXT, v) && !(v >= TITLE[0] - 0.6 && v <= TITLE[1] + 0.6));
  const offRadii = Object.keys(radii).filter((k) => k !== "pill").map(Number).filter((v) => !near(RADII, v));
  const offPads = Object.keys(pads).map(Number).filter((v) => v !== 0 && !near(CARD_PAD, v) && !(v >= 20 && v <= 28));
  const doc = document.documentElement;
  return { text, radii, pads, offText, offRadii, offPads, sideways: Math.max(0, doc.scrollWidth - doc.clientWidth) };
}

const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
let routes;
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  routes = routesFile ? JSON.parse(fs.readFileSync(routesFile, "utf8")) : paths.length ? Object.fromEntries(paths.map((p) => [p, p])) : await defaultRoutes(page);
  await ctx.close();
}

let failed = 0;
const totals = { text: new Set(), radii: new Set(), pads: new Set() };
const list = (a) => (a.length ? a.sort((x, y) => x - y).join(", ") : "none");
for (const [size, viewport] of Object.entries(SIZES)) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
  console.log(`\n== ${size} ${viewport.width}px ==`);
  for (const [name, path] of Object.entries(routes)) {
    errors.length = 0;
    let m;
    try {
      const res = await page.goto(BASE + path, { waitUntil: "networkidle", timeout: 45000 });
      await page.evaluate(() => document.fonts.ready);
      m = await page.evaluate(measure, { TEXT, TITLE, RADII, CARD_PAD });
      m.status = res?.status();
    } catch (e) {
      console.log(`FAIL ${name}: ${String(e).slice(0, 100)}`);
      failed++;
      continue;
    }
    for (const k of Object.keys(m.text)) totals.text.add(k);
    for (const k of Object.keys(m.radii)) totals.radii.add(k);
    for (const k of Object.keys(m.pads)) totals.pads.add(k);
    const off = m.offText.length + m.offRadii.length + m.offPads.length;
    const bad = m.sideways > 0 || errors.length > 0 || m.status >= 400 || (strict && off > 0);
    if (bad) failed++;
    console.log(
      `${bad ? "FAIL" : off ? "WARN" : "ok  "} ${name.padEnd(16)} text sizes ${String(Object.keys(m.text).length).padStart(2)} (off scale: ${list(m.offText)})` +
        ` | corners ${Object.keys(m.radii).length} (off: ${list(m.offRadii)}) | card padding ${Object.keys(m.pads).length} (off: ${list(m.offPads)})` +
        ` | sideways ${m.sideways}px${m.status >= 400 ? ` | HTTP ${m.status}` : ""}${errors.length ? ` | script error: ${errors[0]}` : ""}`,
    );
  }
  await ctx.close();
}
await browser.close();
console.log(`\nAcross all pages: ${totals.text.size} text sizes, ${totals.radii.size} corner sizes, ${totals.pads.size} card paddings.`);
console.log(failed ? `${failed} page check(s) failed.` : "No page scrolls sideways and no page threw a script error.");
process.exit(failed ? 1 : 0);
