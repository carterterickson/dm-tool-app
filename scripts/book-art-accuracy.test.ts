// Book art benchmark: how well find-art.ts finds the pictures on a fixed, hand-labelled page
// set from the DM's own books (scripts/book-art-pages.json). Needs the PDFs on this machine:
//   ART_BOOKS='{"mm":"/path/MM.pdf","phb":"/path/PHB.pdf","dmg":"/path/DMG.pdf"}' pnpm art-accuracy
// Optional ART_LABEL names the run; results go to $ART_OUT (default /tmp/book-art-bench).
// Pages are rendered with pdftoppm; words come from the text layer (pdftotext -bbox), or OCR
// when a page has none, as in the browser importer.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createWorker } from "tesseract.js";
import { expect, it } from "vitest";
import { findArt, inLines, TUNING, type ArtTuning } from "@/features/library/find-art";
import type { LayerItem } from "@/features/library/layer-text";
import type { Box } from "@/features/library/ocr";

type Labelled = { book: string; page: number; art: [number, number, number, number][] };
const DPI = 120;
const OUT = process.env.ART_OUT ?? "/tmp/book-art-bench";
const LABEL = process.env.ART_LABEL ?? "run";
// ART_TUNE='{"withText":{"dark":30,"share":0.08}}' tries other knobs.
const tune: ArtTuning = { ...TUNING, ...(JSON.parse(process.env.ART_TUNE ?? "{}") as Partial<ArtTuning>) };
const books = JSON.parse(process.env.ART_BOOKS ?? "{}") as Record<string, string>;
const { pages } = JSON.parse(readFileSync(join(__dirname, "book-art-pages.json"), "utf8")) as { pages: Labelled[] };

/** pdftoppm's binary PPM (P6) as RGBA. */
function render(pdf: string, page: number) {
  const ppm = execFileSync("pdftoppm", ["-r", String(DPI), "-f", String(page), "-l", String(page), pdf], { maxBuffer: 1 << 30 });
  const head = ppm.subarray(0, 40).toString("latin1");
  const m = /^P6\s+(\d+)\s+(\d+)\s+(\d+)\s/.exec(head)!;
  const width = +m[1];
  const height = +m[2];
  const start = m[0].length;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0, j = start; i < width * height; i++, j += 3) {
    data[i * 4] = ppm[j];
    data[i * 4 + 1] = ppm[j + 1];
    data[i * 4 + 2] = ppm[j + 2];
    data[i * 4 + 3] = 255;
  }
  return { img: { data, width, height }, ppm };
}

function layer(pdf: string, page: number): LayerItem[] {
  const html = execFileSync("pdftotext", ["-q", "-f", String(page), "-l", String(page), "-bbox", pdf, "-"], { maxBuffer: 1 << 28 }).toString();
  const W = Number(/width="([\d.]+)"/.exec(html)?.[1] ?? 1);
  const H = Number(/height="([\d.]+)"/.exec(html)?.[1] ?? 1);
  return [...html.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)].map((m) => ({
    str: m[5],
    x: +m[1] / W,
    y: +m[2] / H,
    w: (+m[3] - +m[1]) / W,
    h: (+m[4] - +m[2]) / H,
  }));
}

/** Share of `a`'s area covered by the union of `bs`, on a 200×200 grid. */
function covered(a: Box, bs: Box[]): number {
  const N = 200;
  let inA = 0;
  let hit = 0;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const px = (x + 0.5) / N;
      const py = (y + 0.5) / N;
      if (px < a.x || px > a.x + a.w || py < a.y || py > a.y + a.h) continue;
      inA++;
      if (bs.some((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h)) hit++;
    }
  return inA ? hit / inA : 0;
}

it("finds the labelled art", { skip: !Object.keys(books).length }, async () => {
  mkdirSync(OUT, { recursive: true });
  const cachePath = join(OUT, "ocr-cache.json");
  const ocrCache: Record<string, LayerItem[]> = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, "utf8")) : {};
  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  const rows: { book: string; page: number; truth: Box[]; found: Box[]; coverage: number[]; precision: number[]; textShare: number[] }[] = [];
  for (const p of pages) {
    const pdf = books[p.book];
    if (!pdf) continue;
    const { img, ppm } = render(pdf, p.page);
    let words = layer(pdf, p.page);
    if (words.map((w) => w.str).join("").length < 40) {
      const key = `${p.book}:${p.page}`;
      if (!ocrCache[key]) {
        worker ??= await createWorker("eng", 1, { langPath: join(process.cwd(), "node_modules/@tesseract.js-data/eng/4.0.0_best_int"), cacheMethod: "none", gzip: true });
        const { data } = await worker.recognize(ppm, {}, { blocks: true });
        ocrCache[key] = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((pa) => pa.lines.flatMap((l) => l.words.map((w) => ({ str: w.text, x: w.bbox.x0 / img.width, y: w.bbox.y0 / img.height, w: (w.bbox.x1 - w.bbox.x0) / img.width, h: (w.bbox.y1 - w.bbox.y0) / img.height })))));
        writeFileSync(cachePath, JSON.stringify(ocrCache));
      }
      words = ocrCache[key];
    }
    const found = findArt(img, words, tune);
    const truth = p.art.map(([x, y, w, h]) => ({ x, y, w, h }));
    const lines = inLines(words.filter((w) => (w.str.match(/[A-Za-z]/g)?.length ?? 0) >= 3));
    rows.push({
      book: p.book,
      page: p.page,
      truth,
      found,
      coverage: truth.map((t) => covered(t, found)),
      precision: found.map((f) => covered(f, truth)),
      // How much of each crop is printed text (word boxes of real lines).
      textShare: found.map((f) => lines.reduce((s, w) => s + covered(w, [f]) * w.w * w.h, 0) / (f.w * f.h)),
    });
  }
  await worker?.terminate();
  const all = (k: "coverage" | "precision" | "textShare", book?: string) => rows.filter((r) => !book || r.book === book).flatMap((r) => r[k]);
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const summary: Record<string, unknown> = {};
  for (const book of [undefined, ...Object.keys(books)]) {
    const cov = all("coverage", book);
    const pre = all("precision", book);
    summary[book ?? "all"] = {
      art: cov.length,
      found: cov.filter((c) => c >= 0.6).length,
      meanCoverage: +mean(cov).toFixed(3),
      crops: pre.length,
      falseCrops: pre.filter((x) => x < 0.3).length,
      meanPrecision: +mean(pre).toFixed(3),
      meanTextShare: +mean(all("textShare", book)).toFixed(3),
    };
  }
  writeFileSync(join(OUT, `result-${LABEL}.json`), JSON.stringify({ summary, rows }, null, 1));
  console.log(LABEL, JSON.stringify(summary, null, 1));
  expect(rows.length).toBeGreaterThan(0);
});
