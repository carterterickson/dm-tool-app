/* eslint-disable @typescript-eslint/no-explicit-any -- scores loosely typed SRD JSON */
// Accuracy benchmark for "Import my PDFs" (T-12.09.07).
// Renders book pages, finds stat blocks, OCRs them with the same engine and model the
// browser uses, parses them, and scores every field against SRD 5.2.1 ground truth.
// Book content stays on this machine: the report holds only counts and field names.
//
// ACCURACY_CONFIG=<config.json> ACCURACY_OUT=<out-dir> pnpm accuracy
// config: { "srd": "<5e-SRD-Monsters.json>", "books": [{ "pdf": "...", "pageOffset": 3,
//           "creatures": [{ "name": "Goblin Warrior", "book_page": 150 }] }] }

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createWorker } from "tesseract.js";
import { test } from "vitest";
import {
  findBlocks,
  type Gray as PixGray,
} from "../src/features/library/find-blocks";
import { pageGutter, prepareForOcr } from "../src/features/library/ocr-prep";
import type { Box } from "../src/features/library/ocr";
import {
  linesInBox,
  ocrLines,
  type LayerItem,
} from "../src/features/library/layer-text";
import { sameEntry, srdNames } from "../src/features/library/srd-names";
import {
  findEntriesOnPage,
  proveText,
} from "../src/features/library/auto-import";
import { review } from "../src/features/library/review";
import {
  reviewItem,
  toItemReference,
} from "../src/features/library/review-item";
import { parseItem, type MagicItem } from "../src/features/library/parse-item";
import {
  reviewSpell,
  toSpellReference,
} from "../src/features/library/review-spell";
import {
  is2024Layout,
  parseSpell,
  type Spell,
} from "../src/features/library/parse-spell";
import { toReference } from "../src/features/library/reference";
import {
  parseStatBlock,
  type Monster,
} from "../src/features/library/parse-statblock";
import {
  checkStatBlock,
  type Issue,
} from "../src/features/library/check-statblock";

const configPath = process.env.ACCURACY_CONFIG ?? "";
const outDir = process.env.ACCURACY_OUT ?? "";
const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

type Gray = { data: Buffer; width: number; height: number };
function readPgm(path: string): Gray {
  const buf = readFileSync(path);
  let pos = 0;
  const tok: string[] = [];
  while (tok.length < 4) {
    while (/\s/.test(String.fromCharCode(buf[pos]))) pos++;
    let s = "";
    while (!/\s/.test(String.fromCharCode(buf[pos])))
      s += String.fromCharCode(buf[pos++]);
    tok.push(s);
  }
  pos++;
  const width = +tok[1],
    height = +tok[2];
  return { width, height, data: buf.subarray(pos, pos + width * height) };
}
function crop(
  img: Gray,
  b: { x: number; y: number; w: number; h: number },
): PixGray {
  // Clamp to the page: segmentation pads boxes, which can run past an edge.
  // A render cut short (a stopped run) has fewer rows than its header says.
  img = {
    ...img,
    height: Math.min(img.height, Math.floor(img.data.length / img.width)),
  };
  const sx = Math.min(img.width - 1, Math.max(0, Math.round(b.x * img.width))),
    sy = Math.min(img.height - 1, Math.max(0, Math.round(b.y * img.height)));
  const sw = Math.max(1, Math.min(img.width - sx, Math.round(b.w * img.width))),
    sh = Math.max(1, Math.min(img.height - sy, Math.round(b.h * img.height)));
  const body = Buffer.alloc(sw * sh);
  for (let y = 0; y < sh; y++)
    img.data.copy(
      body,
      y * sw,
      (sy + y) * img.width + sx,
      (sy + y) * img.width + sx + sw,
    );
  return { data: body, width: sw, height: sh };
}
const toPgm = (g: PixGray) =>
  Buffer.concat([
    Buffer.from(`P5\n${g.width} ${g.height}\n255\n`),
    Buffer.from(g.data),
  ]);
const PREP = process.env.PREP !== "0";

// ---- ground truth in the parser's shape --------------------------------------
const ABBR: Record<string, string> = {
  str: "strength",
  dex: "dexterity",
  con: "constitution",
  int: "intelligence",
  wis: "wisdom",
  cha: "charisma",
};
function truth(g: any) {
  const saves: Record<string, number> = {},
    skills: Record<string, number> = {};
  for (const p of g.proficiencies ?? []) {
    const i: string = p.proficiency.index;
    if (i.startsWith("saving-throw-")) saves[i.slice(13)] = p.value;
    else if (i.startsWith("skill-"))
      skills[i.slice(6).replace(/-/g, " ")] = p.value;
  }
  return { ...g, saves, skills };
}
const numbers = (s: string) => (s.match(/\d+d\d+|\d+/g) ?? []).join(" ");
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
function similarity(a: string, b: string): number {
  const A = words(a).split(" "),
    B = words(b).split(" ");
  const dp = Array.from({ length: A.length + 1 }, () =>
    new Array(B.length + 1).fill(0),
  );
  for (let i = 1; i <= A.length; i++)
    for (let j = 1; j <= B.length; j++)
      dp[i][j] =
        A[i - 1] === B[j - 1]
          ? dp[i - 1][j - 1] + 1
          : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return (2 * dp[A.length][B.length]) / (A.length + B.length || 1);
}
const listSet = (xs: any[]) =>
  xs
    .map((x) => (typeof x === "string" ? x : x.name).toLowerCase().trim())
    .sort()
    .join(", ");
const speedStr = (s: Record<string, any>) =>
  Object.keys(s)
    .sort()
    .map((k) => `${k}:${String(s[k]).replace(/\s+/g, "")}`)
    .join(" ");
const sensesStr = (s: Record<string, any>) =>
  Object.keys(s)
    .sort()
    .map((k) => `${k}:${String(s[k]).replace(/\s+/g, "")}`)
    .join(" ");
const dict = (d: Record<string, number>) =>
  Object.keys(d)
    .sort()
    .map((k) => `${k}${d[k]}`)
    .join(" ");

/** field -> [expected, got]. Numbers that matter at the table come first. */
function compare(m: Monster, gRaw: any): Record<string, [string, string]> {
  const g = truth(gRaw);
  const f: Record<string, [string, string]> = {};
  const put = (k: string, e: unknown, x: unknown) =>
    (f[k] = [String(e), String(x)]);
  put("armor_class", g.armor_class[0]?.value, m.armor_class[0]?.value);
  put("hit_points", g.hit_points, m.hit_points);
  put("hit_dice", String(g.hit_points_roll).replace(/\s+/g, ""), m.hit_dice);
  for (const [, key] of Object.entries(ABBR)) put(key, g[key], (m as any)[key]);
  put("saving_throws", dict(g.saves), dict(m.saving_throws));
  put("skills", dict(g.skills), dict(m.skills));
  put("challenge_rating", g.challenge_rating, m.challenge_rating);
  put("xp", g.xp, m.xp);
  put("proficiency_bonus", g.proficiency_bonus, m.proficiency_bonus);
  put("speed", speedStr(g.speed), speedStr(m.speed));
  put("senses", sensesStr(g.senses), sensesStr(m.senses));
  put(
    "damage_immunities",
    listSet(g.damage_immunities),
    listSet(m.damage_immunities),
  );
  put(
    "damage_resistances",
    listSet(g.damage_resistances),
    listSet(m.damage_resistances),
  );
  put(
    "damage_vulnerabilities",
    listSet(g.damage_vulnerabilities),
    listSet(m.damage_vulnerabilities),
  );
  put(
    "condition_immunities",
    listSet(g.condition_immunities),
    listSet(m.condition_immunities),
  );
  put("size", g.size.toLowerCase(), m.size.toLowerCase());
  put("type", g.type, m.type.replace(/\s*\(.*$/, ""));
  put("alignment", g.alignment, m.alignment);
  put("languages", words(g.languages), words(m.languages));
  for (const [sec, key] of [
    ["special_abilities", "special_abilities"],
    ["actions", "actions"],
    ["bonus_actions", "bonus_actions"],
    ["reactions", "reactions"],
    ["legendary_actions", "legendary_actions"],
  ] as const) {
    const ge: any[] = g[sec] ?? [],
      me = m[key];
    // SRD keeps "(Recharge 5-6)" and "(3/Day)" in a usage field, not the name.
    const nm = (n: string) => words(n.replace(/\s*\([^)]*\)\s*/g, " "));
    put(
      `${key}.names`,
      ge.map((a) => nm(a.name)).join(" | "),
      me.map((a) => nm(a.name)).join(" | "),
    );
    // Every number and dice expression in the rules text, in order (attack bonuses, damage, DCs, ranges).
    // 5e-bits drops the spell list from Spellcasting text, so its numbers can't be compared.
    const ns = (xs: any[]) =>
      xs
        .map((a) => (/^spellcasting/i.test(a.name) ? "-" : numbers(a.desc)))
        .join(" | ");
    put(`${key}.numbers`, ns(ge), ns(me));
  }
  return f;
}
function textScore(m: Monster, g: any): number {
  const all = (xs: any[]) =>
    (xs ?? []).map((a) => `${a.name}. ${a.desc}`).join(" ");
  const secs = [
    "special_abilities",
    "actions",
    "bonus_actions",
    "reactions",
    "legendary_actions",
  ] as const;
  return similarity(
    secs.map((s) => all(g[s])).join(" "),
    secs.map((s) => all((m as any)[s])).join(" "),
  );
}

// ---- run --------------------------------------------------------------------------
test.skipIf(!configPath || !outDir)(
  "import accuracy against SRD ground truth",
  async () => {
    const cfg = JSON.parse(readFileSync(configPath, "utf8"));
    const srd: any[] = JSON.parse(readFileSync(cfg.srd, "utf8"));
    mkdirSync(join(outDir, "pages"), { recursive: true });
    const gtCache = new Map<string, Map<string, any>>();
    const gtFor = (path?: string) => {
      const key = path ?? cfg.srd;
      if (!gtCache.has(key)) {
        const list: any[] = path ? JSON.parse(readFileSync(path, "utf8")) : srd;
        gtCache.set(key, new Map(list.map((m) => [norm(m.name), m])));
      }
      return gtCache.get(key)!;
    };
    // The tool's cross-check: the same creature in the SRD 5.2.1, found by the name read.
    const refFor = (name: string) => {
      const e = gtFor().get(norm(name));
      return e ? toReference(e, "the SRD 5.2.1", "2024") : null;
    };
    const POOL = Number(process.env.POOL ?? 3);
    const workers = await Promise.all(
      Array.from({ length: POOL }, () =>
        createWorker("eng", 1, {
          langPath: join(process.cwd(), "public", "ocr"),
          cachePath: join(outDir, "cache"),
          gzip: true,
        }),
      ),
    );

    type Job = {
      pdf: string;
      pdfPage: number;
      expected: string[];
      bookPage: number;
      book: string;
      gt: Map<string, any>;
      scan: boolean;
      // Selections a DM would drag (one box per column), from the PDF text layer.
      kind?: "spell" | "item";
      selections?: {
        name: string;
        boxes: Box[];
        layer: string;
        words?: any[];
        spansPages?: true;
        extra?: { page: number; box: Box; words: LayerItem[] }[];
      }[];
    };
    const jobs: Job[] = [];
    for (const book of cfg.books) {
      const gt = gtFor(book.gt);
      const label = book.label ?? book.pdf;
      // Scan mode: every stat block on these PDF pages, scored by internal checks,
      // and against ground truth when the name is found there.
      for (const p of book.pages ?? [])
        jobs.push({
          pdf: book.pdf,
          pdfPage: p,
          expected: [],
          bookPage: p - (book.pageOffset ?? 0),
          book: label,
          gt,
          scan: true,
        });
      // Auto mode: the entries the automatic import finds on these pages by itself.
      if (book.auto) {
        const found = await autoSelections(
          book.pdf,
          book.auto.from,
          book.auto.to,
          book.kind === "item" ? "item" : "spell",
          book.auto.ocrPages ? workers[0] : null,
        );
        writeFileSync(
          join(outDir, "auto-found.json"),
          JSON.stringify(found.map((f) => ({ ...f, words: undefined }))),
        );
        book.selections = join(outDir, "auto-selections.json");
        writeFileSync(book.selections, JSON.stringify(found));
      }
      if (book.selections) {
        const sel: any[] = JSON.parse(readFileSync(book.selections, "utf8"));
        const byPdfPage = new Map<number, any[]>();
        for (const x of sel.filter((x) => x.boxes))
          byPdfPage.set(x.pdfPage, [...(byPdfPage.get(x.pdfPage) ?? []), x]);
        for (const [p, list] of byPdfPage)
          jobs.push({
            pdf: book.pdf,
            pdfPage: p,
            expected: [],
            bookPage: p - (book.pageOffset ?? 0),
            book: label,
            gt,
            scan: false,
            selections: list,
            kind: book.kind,
          });
      }
      const byPage = new Map<number, string[]>();
      for (const c of book.creatures ?? []) {
        if (!gt.has(norm(c.name))) continue;
        byPage.set(c.book_page, [...(byPage.get(c.book_page) ?? []), c.name]);
      }
      for (const [bookPage, expected] of [...byPage].sort(
        (a, b) => a[0] - b[0],
      ))
        jobs.push({
          pdf: book.pdf,
          pdfPage: bookPage + book.pageOffset,
          expected,
          bookPage,
          book: label,
          gt,
          scan: false,
        });
    }
    if (process.env.SAMPLE) {
      const k = Number(process.env.SAMPLE);
      const keep = jobs.filter((_, i) => i % k === 0);
      jobs.splice(0, jobs.length, ...keep);
    }
    if (process.env.LIMIT) jobs.splice(Number(process.env.LIMIT));
    const DPI = process.env.DPI ?? "180"; // the browser renders at RENDER_SCALE 2.5 = 180 dpi

    // OCR results are cached per page and box, so parser changes re-score in seconds.
    const cachePath = join(outDir, "ocr-cache.json");
    const ocrCache: Record<string, { text: string; confidence: number }> =
      existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, "utf8")) : {};
    const results: any[] = [];
    let next = 0;
    async function run(w: Awaited<ReturnType<typeof createWorker>>) {
      while (next < jobs.length) {
        const job = jobs[next++];
        if (next % 25 === 0) writeFileSync(cachePath, JSON.stringify(ocrCache));
        const base = join(
          outDir,
          "pages",
          `${norm(job.pdf).slice(-12)}-${job.pdfPage}-${DPI}`,
        );
        if (!render(job.pdf, job.pdfPage, DPI, base)) continue;
        const img = readPgm(base + ".pgm");
        // The parts of an entry that run onto the next page, read the same way.
        const otherPage = (page: number, dpi: string) => {
          const b = join(
            outDir,
            "pages",
            `${norm(job.pdf).slice(-12)}-${page}-${dpi}`,
          );
          return render(job.pdf, page, dpi, b)
            ? { base: b, img: readPgm(b + ".pgm") }
            : null;
        };
        const ocrBox = async (pg: { base: string; img: Gray }, b: Box) => {
          const k = `${pg.base}|${[b.x, b.y, b.w, b.h].map((v) => v.toFixed(4)).join(",")}|prep2`;
          if (!ocrCache[k]) {
            const rd = [];
            for (const part of prepareForOcr(crop(pg.img, b), false))
              rd.push((await w.recognize(toPgm(part))).data);
            ocrCache[k] = {
              text: rd.map((d) => d.text).join("\n"),
              confidence: Math.min(...rd.map((d) => d.confidence)),
            };
          }
          return ocrCache[k].text;
        };
        const extraText = async (
          sel: { extra?: { page: number; box: Box }[] },
          dpi: string,
        ) => {
          const out: string[] = [];
          for (const x of sel.extra ?? []) {
            const pg = otherPage(x.page, dpi);
            if (pg) out.push(await ocrBox(pg, x.box));
          }
          return out;
        };
        if (job.selections) {
          for (const sel of job.selections) {
            const texts: string[] = [];
            let conf = 100;
            for (const box of sel.boxes) {
              const key = `${base}|${[box.x, box.y, box.w, box.h].map((v) => v.toFixed(4)).join(",")}${PREP ? "|prep2" : ""}`;
              if (!ocrCache[key]) {
                const parts = PREP
                  ? prepareForOcr(crop(img, box), false)
                  : [crop(img, box)];
                const reads = [];
                for (const part of parts)
                  reads.push((await w.recognize(toPgm(part))).data);
                ocrCache[key] = {
                  text: reads.map((d) => d.text).join("\n"),
                  confidence: Math.min(...reads.map((d) => d.confidence)),
                };
              }
              texts.push(ocrCache[key].text);
              conf = Math.min(conf, ocrCache[key].confidence);
            }
            texts.push(...(await extraText(sel, DPI)));
            const ocr = texts.join("\n");
            const g = job.gt.get(norm(sel.name));
            const layerText = sel.words
              ? [
                  ...sel.boxes.map((b) => linesInBox(sel.words!, b)),
                  ...(sel.extra ?? []).map((x) => linesInBox(x.words, x.box)),
                ].join("\n")
              : sel.layer;
            if (job.kind === "item") {
              const known = [...job.gt.values()].map((x: any) => x.name);
              const reads: [string, ReturnType<typeof reviewItem>][] = [
                ["ocr", reviewItem(ocr, { knownNames: known })],
                ["layer", reviewItem(layerText, { knownNames: known })],
              ];
              const mg = reviewItem(ocr, { layerText, knownNames: known });
              reads.push(["merged", mg]);
              const g0 =
                gtByName(job.gt, sel.name) ?? gtByName(job.gt, mg.item.name);
              if (g0)
                reads.push([
                  "merged+ref",
                  reviewItem(ocr, {
                    layerText,
                    knownNames: known,
                    reference: {
                      ...toItemReference(g0, "the SRD 5.2.1"),
                      sameText: true,
                    },
                  }),
                ]);
              // The DMG pages have no text layer, so only an SRD-proven entry files itself.
              const fin = reads[reads.length - 1][1];
              reads.push([
                "auto",
                { ...fin, filed: !fin.issues.length && !!g0 } as any,
              ]);
              // Experiment: prove an item without the SRD, from a sharp 300 dpi read that
              // agrees with the page read. Scored against the SRD items to see if it is safe.
              const D2 = process.env.SECOND_DPI;
              if (D2) {
                const base2 = base.replace(new RegExp(`-${DPI}$`), `-${D2}`);
                let sharpText = "";
                if (render(job.pdf, job.pdfPage, D2, base2)) {
                  const img2 = readPgm(base2 + ".pgm");
                  const sharp: string[] = [];
                  for (const b of sel.boxes) {
                    const key2 = `${base2}|${[b.x, b.y, b.w, b.h].map((v) => v.toFixed(4)).join(",")}|prep2`;
                    if (!ocrCache[key2]) {
                      const rd = [];
                      for (const part of prepareForOcr(crop(img2, b), false))
                        rd.push((await w.recognize(toPgm(part))).data);
                      ocrCache[key2] = {
                        text: rd.map((d) => d.text).join("\n"),
                        confidence: Math.min(...rd.map((d) => d.confidence)),
                      };
                    }
                    sharp.push(ocrCache[key2].text);
                  }
                  sharp.push(...(await extraText(sel, D2)));
                  sharpText = sharp.join("\n");
                }
                const nr = reviewItem(ocr, {
                  layerText,
                  sharpText,
                  knownNames: known,
                });
                const p = (t: string) => (t.trim() ? parseItem(t).item : null);
                const pv = proveText(
                  nr.item,
                  { ocr: p(ocr), sharp: p(sharpText), layer: p(layerText) },
                  (x) => x.description,
                );
                reads.push([
                  "noref",
                  {
                    ...nr,
                    item: { ...nr.item, description: pv.take.description },
                    filed: !nr.issues.length && pv.proven,
                  } as any,
                ]);
              }
              for (const [source, r] of reads)
                results.push({
                  filed: (r as any).filed,
                  name: g0?.name ?? r.item.name,
                  book: job.book,
                  bookPage: job.bookPage,
                  kind: "item",
                  spansPages: sel.spansPages,
                  source,
                  detected: true,
                  fields: g0 ? compareItem(r.item, g0) : undefined,
                  flagged: r.issues.map((i) => i.field),
                  issues: r.issues.map(({ choices, ...i }) => ({
                    ...i,
                    choices: choices?.map((c) => c.label),
                  })),
                  fixes: r.fixes,
                  spell: { description: r.item.description, higher_level: "" },
                  item: r.item,
                  ocr: source === "layer" ? layerText : ocr,
                });
              continue;
            }
            if (job.kind === "spell") {
              const known = [...job.gt.values()].map((x: any) => x.name);
              const D2 = process.env.SECOND_DPI;
              const reads: [string, ReturnType<typeof reviewSpell>][] = [
                ["ocr", reviewSpell(ocr, { knownNames: known })],
                ["layer", reviewSpell(layerText, { knownNames: known })],
              ];
              const mg = reviewSpell(ocr, { layerText, knownNames: known });
              reads.push(["merged", mg]);
              if (D2) {
                let sharpText = "";
                if (
                  mg.issues.some((i) => i.fixOnly) ||
                  !proveSpell(mg.spell, ocr, layerText, "").proven
                ) {
                  const base2 = base.replace(new RegExp(`-${DPI}$`), `-${D2}`);
                  if (render(job.pdf, job.pdfPage, D2, base2)) {
                    const img2 = readPgm(base2 + ".pgm");
                    const sharp: string[] = [];
                    for (const b of sel.boxes) {
                      const key2 = `${base2}|${[b.x, b.y, b.w, b.h].map((v) => v.toFixed(4)).join(",")}|prep2`;
                      if (!ocrCache[key2]) {
                        const rd = [];
                        for (const part of prepareForOcr(crop(img2, b), false))
                          rd.push((await w.recognize(toPgm(part))).data);
                        ocrCache[key2] = {
                          text: rd.map((d) => d.text).join("\n"),
                          confidence: Math.min(...rd.map((d) => d.confidence)),
                        };
                      }
                      sharp.push(ocrCache[key2].text);
                    }
                    sharp.push(...(await extraText(sel, D2)));
                    sharpText = sharp.join("\n");
                  }
                }
                reads.push([
                  "merged3",
                  reviewSpell(ocr, { layerText, sharpText, knownNames: known }),
                ]);
                const g0 =
                  gtByName(job.gt, sel.name) ?? gtByName(job.gt, mg.spell.name);
                if (g0)
                  reads.push([
                    "merged3+ref",
                    reviewSpell(ocr, {
                      layerText,
                      sharpText,
                      knownNames: known,
                      reference: {
                        ...toSpellReference(g0, "the SRD 5.2.1"),
                        sameText: is2024Layout(ocr),
                      },
                    }),
                  ]);
                // What the whole-book import does: the final entry, with its text taken
                // from a read the text layer confirms, filed only when proven.
                const fin = reads[reads.length - 1][1];
                // The SRD is the stronger proof: its text is never swapped out.
                const pv = g0
                  ? { take: fin.spell, proven: true }
                  : proveSpell(fin.spell, ocr, layerText, sharpText);
                const spell = {
                  ...fin.spell,
                  description: pv.take.description,
                  higher_level: pv.take.higher_level,
                };
                reads.push([
                  "auto",
                  {
                    ...fin,
                    spell,
                    filed: !fin.issues.length && (!!g0 || pv.proven),
                  } as any,
                ]);
              }
              const gs =
                gtByName(job.gt, sel.name) ??
                gtByName(job.gt, reads[2][1].spell.name);
              for (const [source, r] of reads)
                results.push({
                  name: gs?.name ?? r.spell.name,
                  book: job.book,
                  bookPage: job.bookPage,
                  kind: "spell",
                  spansPages: sel.spansPages,
                  source,
                  detected: true,
                  fields: gs ? compareSpell(r.spell, gs) : undefined,
                  flagged: r.issues.map((i) => i.field),
                  issues: r.issues.map(({ choices, ...i }) => ({
                    ...i,
                    choices: choices?.map((c) => c.label),
                  })),
                  fixes: r.fixes,
                  spell: r.spell,
                  filed: (r as any).filed,
                  ocr: source === "layer" ? layerText : ocr,
                });
              continue;
            }
            const push = (
              source: string,
              text: string,
              monster: Monster,
              issues: any[],
              extra: any = {},
            ) =>
              results.push({
                name: g?.name ?? monster.name,
                book: job.book,
                bookPage: job.bookPage,
                source,
                detected: true,
                confidence: Math.round(conf),
                fields: g ? compare(monster, g) : undefined,
                flagged: issues.map((i) => i.field),
                issues: issues.map(({ choices, ...i }) => ({
                  ...i,
                  choices: choices?.map((c: any) => c.label),
                })),
                ocr: text,
                monster,
                text: g ? Number(textScore(monster, g).toFixed(3)) : undefined,
                ...extra,
              });
            for (const [source, text] of [
              ["ocr", ocr],
              ["layer", layerText],
            ] as const) {
              const parsed = parseStatBlock(text);
              push(source, text, parsed.monster, [
                ...parsed.flags,
                ...checkStatBlock(parsed.monster),
              ]);
            }
            const fx = review(ocr);
            push("ocr+fix", ocr, fx.monster, fx.issues, { fixes: fx.fixes });
            const mg = review(ocr, { layerText });
            push("merged", ocr, mg.monster, mg.issues, {
              fixes: mg.fixes,
              usedLayer: mg.usedLayer,
            });
            // The tool's third read: a sharper OCR pass when something is still unsure.
            const D2 = process.env.SECOND_DPI;
            if (D2) {
              let sharpText = "";
              if (mg.issues.some((i) => i.fixOnly)) {
                const base2 = base.replace(new RegExp(`-${DPI}$`), `-${D2}`);
                if (render(job.pdf, job.pdfPage, D2, base2)) {
                  const img2 = readPgm(base2 + ".pgm");
                  const sharp: string[] = [];
                  for (const b of sel.boxes) {
                    const key2 = `${base2}|${[b.x, b.y, b.w, b.h].map((v) => v.toFixed(4)).join(",")}|prep2`;
                    if (!ocrCache[key2]) {
                      const reads = [];
                      for (const part of prepareForOcr(crop(img2, b), false))
                        reads.push((await w.recognize(toPgm(part))).data);
                      ocrCache[key2] = {
                        text: reads.map((d) => d.text).join("\n"),
                        confidence: Math.min(...reads.map((d) => d.confidence)),
                      };
                    }
                    sharp.push(ocrCache[key2].text);
                  }
                  sharpText = sharp.join("\n");
                }
              }
              const m3 = review(ocr, { layerText, sharpText });
              push("merged3", ocr, m3.monster, m3.issues, {
                fixes: m3.fixes,
                usedLayer: m3.usedLayer,
              });
              const mr = review(ocr, {
                layerText,
                sharpText,
                reference: refFor(m3.monster.name),
              });
              push("merged3+ref", ocr, mr.monster, mr.issues, {
                fixes: mr.fixes,
                usedLayer: mr.usedLayer,
              });
            }
          }
          process.stdout.write(`\r${next}/${jobs.length} pages`);
          continue;
        }
        const found: {
          name: string;
          area: number;
          parsed: ReturnType<typeof parseStatBlock>;
          conf: number;
          issues: Issue[];
          ocr: string;
          box: Box;
        }[] = [];
        const boxes = findBlocks(img);
        if (process.env.DUMP_BOXES)
          writeFileSync(base + ".boxes.json", JSON.stringify(boxes));
        for (const box of boxes) {
          const key = `${base}|${[box.x, box.y, box.w, box.h].map((v) => v.toFixed(4)).join(",")}${PREP ? "|prep2" : ""}`;
          if (!ocrCache[key]) {
            const parts = PREP
              ? prepareForOcr(crop(img, box), box.w > 0.6)
              : [crop(img, box)];
            const reads = [];
            for (const part of parts)
              reads.push((await w.recognize(toPgm(part))).data);
            ocrCache[key] = {
              text: reads.map((d) => d.text).join("\n"),
              confidence: Math.min(...reads.map((d) => d.confidence)),
            };
          }
          const data = ocrCache[key];
          const parsed = parseStatBlock(data.text);
          if (!parsed.monster.name) continue;
          found.push({
            name: parsed.monster.name,
            area: box.w * box.h,
            parsed,
            conf: data.confidence,
            issues: [...parsed.flags, ...checkStatBlock(parsed.monster)],
            ocr: data.text,
            box,
          });
        }
        if (job.scan) {
          for (const h of found) {
            const g = job.gt.get(norm(h.name));
            results.push({
              name: h.name,
              book: job.book,
              bookPage: job.bookPage,
              detected: true,
              scan: true,
              confidence: Math.round(h.conf),
              fields: g ? compare(h.parsed.monster, g) : undefined,
              flagged: h.issues.map((i) => i.field),
              issues: h.issues,
              ocr: h.ocr,
              monster: h.parsed.monster,
            });
          }
        }
        for (const name of job.expected) {
          const hits = found
            .filter((f) => norm(f.name) === norm(name))
            .sort((a, b) => b.area - a.area);
          const g = job.gt.get(norm(name));
          if (!hits.length) {
            results.push({
              name,
              bookPage: job.bookPage,
              detected: false,
              seen: found.map((f) => f.name),
            });
            continue;
          }
          const h = hits[0];
          const fields = compare(h.parsed.monster, g);
          results.push({
            name,
            book: job.book,
            bookPage: job.bookPage,
            detected: true,
            confidence: Math.round(h.conf),
            fields,
            flagged: h.issues.map((i) => i.field),
            issues: h.issues,
            ocr: h.ocr,
            text: Number(textScore(h.parsed.monster, g).toFixed(3)),
            source: "ocr",
          });
          if (process.env.SECOND_DPI) {
            // A second OCR pass at a higher resolution, merged like a text layer.
            const D2 = process.env.SECOND_DPI;
            const base2 = base.replace(new RegExp(`-${DPI}$`), `-${D2}`);
            if (!render(job.pdf, job.pdfPage, D2, base2)) continue;
            const img2 = readPgm(base2 + ".pgm");
            const b = h.box;
            const key2 = `${base2}|${[b.x, b.y, b.w, b.h].map((v) => v.toFixed(4)).join(",")}|prep2`;
            if (!ocrCache[key2]) {
              const reads = [];
              for (const part of prepareForOcr(crop(img2, b), b.w > 0.6))
                reads.push((await w.recognize(toPgm(part))).data);
              ocrCache[key2] = {
                text: reads.map((d) => d.text).join("\n"),
                confidence: Math.min(...reads.map((d) => d.confidence)),
              };
            }
            const sc = review(h.ocr, {
              layerText: ocrCache[key2].text,
              secondSource: "ocr",
            });
            results.push({
              name,
              book: job.book,
              bookPage: job.bookPage,
              detected: true,
              fields: compare(sc.monster, g),
              flagged: sc.issues.map((i) => i.field),
              issues: sc.issues.map(({ choices, ...i }) => ({
                ...i,
                choices: choices?.map((c) => c.label),
              })),
              fixes: sc.fixes,
              usedLayer: sc.usedLayer,
              ocr: h.ocr,
              text: Number(textScore(sc.monster, g).toFixed(3)),
              source: "merged",
            });
            const sr = review(h.ocr, {
              layerText: ocrCache[key2].text,
              secondSource: "ocr",
              reference: refFor(sc.monster.name),
            });
            results.push({
              name,
              book: job.book,
              bookPage: job.bookPage,
              detected: true,
              fields: compare(sr.monster, g),
              flagged: sr.issues.map((i) => i.field),
              issues: sr.issues.map(({ choices, ...i }) => ({
                ...i,
                choices: choices?.map((c) => c.label),
              })),
              fixes: sr.fixes,
              ocr: h.ocr,
              text: Number(textScore(sr.monster, g).toFixed(3)),
              source: "merged+ref",
            });
          }
          const fx = review(h.ocr);
          results.push({
            name,
            book: job.book,
            bookPage: job.bookPage,
            detected: true,
            confidence: Math.round(h.conf),
            fields: compare(fx.monster, g),
            flagged: fx.issues.map((i) => i.field),
            issues: fx.issues.map(({ choices, ...i }) => ({
              ...i,
              choices: choices?.map((c) => c.label),
            })),
            fixes: fx.fixes,
            ocr: h.ocr,
            text: Number(textScore(fx.monster, g).toFixed(3)),
            source: "ocr+fix",
          });
        }
        process.stdout.write(`\r${next}/${jobs.length} pages`);
      }
    }
    await Promise.all(workers.map(run));
    await Promise.all(workers.map((w) => w.terminate()));
    writeFileSync(cachePath, JSON.stringify(ocrCache));
    writeFileSync(
      join(outDir, "results.json"),
      JSON.stringify(results, null, 1),
    );
    console.log(`\nwrote ${results.length} results`);
  },
);

/** Render one page to a .pgm; false when the page can't be rendered. Output is
 * discarded because damaged PDFs print thousands of syntax warnings. */
function render(pdf: string, page: number, dpi: string, base: string): boolean {
  if (existsSync(base + ".pgm")) return true;
  try {
    execFileSync(
      "pdftoppm",
      [
        "-q",
        "-gray",
        "-r",
        dpi,
        "-f",
        String(page),
        "-l",
        String(page),
        "-singlefile",
        pdf,
        base,
      ],
      { stdio: "ignore" },
    );
  } catch {
    // fall through to the existence check
  }
  return existsSync(base + ".pgm");
}

/** A spell read against the SRD's copy, field by field, as comparable strings. */
function compareSpell(s: Spell, g: any): Record<string, [string, string]> {
  const low = (v: unknown) =>
    String(v ?? "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  const f: Record<string, [string, string]> = {};
  const put = (k: string, e: unknown, x: unknown) => (f[k] = [low(e), low(x)]);
  // The book prints the full name ("Bigby's Hand"); the SRD a generic one.
  put(
    "name",
    norm(g.name),
    sameEntry(s.name, g.name) ? norm(g.name) : norm(s.name),
  );
  put("level", g.level, s.level);
  put("school", g.school?.name, s.school);
  put(
    "classes",
    (g.classes ?? [])
      .map((c: any) => c.name)
      .sort()
      .join(","),
    [...s.classes].sort().join(","),
  );
  put("casting_time", g.casting_time, s.casting_time);
  put("ritual", g.ritual, s.ritual);
  // A few SRD entries misprint "Component:" so it lands in the range.
  const [gRange, gComp] = String(g.range ?? "").split(/\s*Component:\s*/i);
  put("range", gRange, s.range);
  put(
    "components",
    gComp ? gComp.replace(/\s/g, "") : (g.components ?? []).join(","),
    s.components.join(","),
  );
  put(
    "material",
    (g.material ?? "").replace(/[^a-z0-9]/gi, ""),
    s.material.replace(/[^a-z0-9]/gi, ""),
  );
  put("duration", g.duration, s.duration.replace(/^Concentration,\s*/i, ""));
  put("concentration", g.concentration, s.concentration);
  // The SRD files put a cantrip's upgrade in the description, so the numbers of the
  // two paragraphs are compared together.
  put(
    "text.numbers",
    numbers(`${g.description ?? ""} ${g.higher_level ?? ""}`),
    numbers(`${s.description} ${s.higher_level}`),
  );
  f["description.words"] = [
    "1",
    similarity(g.description ?? "", s.description) >= 0.9 ? "1" : "0",
  ];
  return f;
}

/** Every spell the automatic import finds on a range of pages, from the PDF's word
 * boxes (pdftotext -bbox, the same positions pdf.js gives the browser). An entry that
 * runs onto the next page keeps only its first page's boxes here, and says so. */
async function autoSelections(
  pdf: string,
  from: number,
  to: number,
  kind: "spell" | "item",
  ocr: Awaited<ReturnType<typeof createWorker>> | null,
) {
  const out: {
    name: string;
    pdfPage: number;
    boxes: Box[];
    words: LayerItem[];
    spansPages?: true;
    extra?: { page: number; box: Box; words: LayerItem[] }[];
  }[] = [];
  const add = (pdfPage: number, words: LayerItem[]) => {
    const { lead, entries } = findEntriesOnPage(words, kind);
    // The text above the first entry continues the last entry of the page before.
    const last = out[out.length - 1];
    if (lead.length && last && last.pdfPage === pdfPage - 1) {
      last.spansPages = true;
      last.extra = [
        ...(last.extra ?? []),
        ...lead.map((box) => ({ page: pdfPage, box, words })),
      ];
    }
    for (const e of entries)
      out.push({ name: e.name, pdfPage, boxes: e.boxes, words });
  };
  if (ocr) {
    // No text layer: the whole page is OCR'd and its line boxes stand in for one.
    const cachePath = join(outDir, "page-lines.json");
    const cache: Record<string, LayerItem[]> = existsSync(cachePath)
      ? JSON.parse(readFileSync(cachePath, "utf8"))
      : {};
    for (let p = from; p <= to; p++) {
      if (!cache[p]) {
        const base = join(outDir, "pages", `auto-${p}-180`);
        if (!render(pdf, p, "180", base)) continue;
        const img = readPgm(base + ".pgm");
        // One column at a time, like the browser.
        const g = pageGutter(img as any);
        cache[p] = [];
        for (const [x0, x1] of [
          [0, g],
          [g, img.width],
        ]) {
          const col = crop(img, {
            x: x0 / img.width,
            y: 0,
            w: (x1 - x0) / img.width,
            h: 1,
          });
          const { data } = await ocr.recognize(
            toPgm(col),
            {},
            { blocks: true },
          );
          cache[p].push(
            ...ocrLines(data.blocks as any, col.width, col.height, {
              x: x0,
              pageWidth: img.width,
            }),
          );
        }
        writeFileSync(cachePath, JSON.stringify(cache));
      }
      add(p, cache[p]);
    }
    return out;
  }
  const html = execFileSync(
    "pdftotext",
    ["-q", "-f", String(from), "-l", String(to), "-bbox", pdf, "-"],
    { maxBuffer: 1 << 30 },
  ).toString();
  const pages = html.split(/<page /).slice(1);
  pages.forEach((pg, k) => {
    const pdfPage = from + k;
    const W = Number(pg.match(/width="([\d.]+)"/)![1]);
    const H = Number(pg.match(/height="([\d.]+)"/)![1]);
    const words: LayerItem[] = [];
    for (const m of pg.matchAll(
      /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g,
    ))
      words.push({
        str: m[5]
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .replace(/&#39;|&apos;/g, "'"),
        x: +m[1] / W,
        y: +m[2] / H,
        w: (+m[3] - +m[1]) / W,
        h: (+m[4] - +m[2]) / H,
      });
    add(pdfPage, words);
  });
  return out;
}

function compareItem(it: MagicItem, g: any): Record<string, [string, string]> {
  const flat = (v: unknown) =>
    String(v ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const cat = String(g.desc ?? "").split("\n")[0];
  const desc = String(g.desc ?? "")
    .split("\n")
    .slice(1)
    .join(" ");
  const sameType =
    flat(it.category).startsWith(flat(cat)) ||
    flat(cat).startsWith(flat(it.category));
  return {
    name: [
      norm(g.name),
      sameEntry(it.name, g.name) ? norm(g.name) : norm(it.name),
    ],
    category: [flat(cat), sameType ? flat(cat) : flat(it.category)],
    rarity: [flat(g.rarity?.name), flat(it.rarity)],
    attunement: [String(!!g.attunement), String(it.attunement)],
    "description.numbers": [numbers(desc), numbers(it.description)],
    "description.words": [
      "1",
      similarity(desc, it.description) >= 0.9 ? "1" : "0",
    ],
  };
}

/** proveText for a spell's text, from the reads the benchmark has. */
function proveSpell(chosen: Spell, ocr: string, layer: string, sharp: string) {
  const p = (t: string) => (t.trim() ? parseSpell(t).spell : null);
  return proveText(
    chosen,
    { ocr: p(ocr), layer: p(layer), sharp: p(sharp) },
    (x) => `${x.description} ${x.higher_level}`,
  );
}

/** The SRD entry for a name read from a book, under its generic SRD name too. */
function gtByName(gt: Map<string, any>, name: string) {
  for (const n of srdNames(name)) {
    const g = gt.get(norm(n));
    if (g) return g;
  }
  return undefined;
}
