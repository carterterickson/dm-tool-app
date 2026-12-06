// Finds the pictures (painted art, item drawings, maps) on a rendered book page. Pure: works
// on RGBA pixels, so it runs in the browser (canvas) and in Node (tests).
//
// A scanned book page is one big image, so the art can't be pulled out of the PDF as its own
// file. Instead we look at the page in small cells: paper and text average out light and grey,
// while art is darker or more colourful over a wide area. Neighbouring art cells are joined,
// and each joined area big enough to be a picture is returned as a box.

import type { LayerItem } from "./layer-text";
import type { Box } from "./ocr";

export type Rgba = {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
};

/** Cells across the page. Around 1/90 of the page is a few letters wide. */
const COLS = 90;

/** Smallest picture kept, as page fractions. */
const MIN_W = 0.14;
const MIN_H = 0.09;
const MIN_AREA = 0.03;

/** How far a pixel's colour (not brightness) must be from the paper's to count as colour. */
const HUE = 30;
/** An edge row or column of a picture's box with less art than this is shaved off. */
const SHAVE = 0.3;
/** Margin added around each picture, as a page fraction, so faded edges aren't cut. */
const PAD = 0.012;

/**
 * When a cell is art: its average is `dark` darker than paper, or `share` of its pixels are
 * coloured. Without the page's words the bar is high, so text can't pass for art; with them,
 * text cells are cleared first and pale drawings (metal, ink) can count.
 */
const BARS = {
  blind: { dark: 105, share: 0.3 },
  withText: { dark: 45, share: 0.12 },
};

export type ArtCells = { cols: number; rows: number; on: Uint8Array };

/** Mark each cell as art (1) or not (0). */
export function artCells(img: Rgba, bar = BARS.blind): ArtCells {
  const { width, height, data } = img;
  const cell = Math.max(1, Math.round(width / COLS));
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const on = new Uint8Array(cols * rows);
  // Paper colour: the median colour of the brightest cells. Pages can be tinted (parchment),
  // so colour is measured against the paper, not against grey.
  const sums = {
    r: new Float64Array(cols * rows),
    g: new Float64Array(cols * rows),
    b: new Float64Array(cols * rows),
  };
  const n = new Uint32Array(cols * rows);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / cell) * cols;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const c = row + Math.floor(x / cell);
      sums.r[c] += data[i];
      sums.g[c] += data[i + 1];
      sums.b[c] += data[i + 2];
      n[c]++;
    }
  }
  const lum = new Float64Array(cols * rows);
  for (let c = 0; c < on.length; c++) {
    const k = n[c] || 1;
    lum[c] = (sums.r[c] * 0.299 + sums.g[c] * 0.587 + sums.b[c] * 0.114) / k;
  }
  const order = [...lum.keys()]
    .sort((a, z) => lum[z] - lum[a])
    .slice(0, Math.max(1, Math.floor(on.length * 0.3)));
  const median = (f: (c: number) => number) => {
    const v = order.map(f).sort((a, z) => a - z);
    return v[Math.floor(v.length / 2)];
  };
  const pr = median((c) => sums.r[c] / (n[c] || 1));
  const pg = median((c) => sums.g[c] / (n[c] || 1));
  const pb = median((c) => sums.b[c] / (n[c] || 1));
  const paper = 0.299 * pr + 0.587 * pg + 0.114 * pb;
  // Share of each cell's pixels whose colour (not just brightness) differs from the paper.
  const coloured = new Uint32Array(cols * rows);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / cell) * cols;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const dr = data[i] - pr;
      const dg = data[i + 1] - pg;
      const db = data[i + 2] - pb;
      const m = (dr + dg + db) / 3;
      if (Math.max(Math.abs(dr - m), Math.abs(dg - m), Math.abs(db - m)) > HUE)
        coloured[row + Math.floor(x / cell)]++;
    }
  }
  for (let c = 0; c < on.length; c++) {
    const k = n[c] || 1;
    const dark = paper - lum[c];
    // Text is ink on paper: a little darker on average, no new colour. Art is colourful over
    // much of a cell, or solid dark.
    if (dark > bar.dark || coloured[c] / k > bar.share) on[c] = 1;
  }
  return { cols, rows, on };
}

function grow(
  src: Uint8Array,
  cols: number,
  rows: number,
  r: number,
  want: 0 | 1,
) {
  const out = new Uint8Array(src.length);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      let hit = want === 1 ? 0 : 1;
      for (let dy = -r; dy <= r && hit !== want; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const yy = y + dy;
          const xx = x + dx;
          const v =
            yy < 0 || yy >= rows || xx < 0 || xx >= cols
              ? 0
              : src[yy * cols + xx];
          if (v === want) {
            hit = want;
            break;
          }
        }
      out[y * cols + x] = hit;
    }
  return out;
}

/**
 * Picture boxes as page fractions, biggest first. `text` is the page's words (text layer or
 * OCR), when known: a cell under a word is text, never art, which keeps coloured headings,
 * tinted tables and sidebars out.
 */
export function findArt(img: Rgba, text?: readonly LayerItem[]): Box[] {
  const words = text?.filter(isWord) ?? [];
  // A page with real text known (40+ words) can use the lower bar.
  const known = words.length >= 40;
  const { cols, rows, on } = artCells(img, known ? BARS.withText : BARS.blind);
  if (words.length) clearText(on, cols, rows, words);
  // Close small gaps (a chain, a thin edge) without joining pictures far apart.
  const closed = grow(grow(on, cols, rows, 2, 1), cols, rows, 2, 0);
  const seen = new Int32Array(closed.length).fill(-1);
  const boxes: { box: Box; fill: number }[] = [];
  const stack: number[] = [];
  for (let s = 0; s < closed.length; s++) {
    if (!closed[s] || seen[s] >= 0) continue;
    let x0 = cols;
    let y0 = rows;
    let x1 = 0;
    let y1 = 0;
    let count = 0;
    let raw = 0;
    stack.push(s);
    seen[s] = s;
    while (stack.length) {
      const c = stack.pop()!;
      const x = c % cols;
      const y = (c - x) / cols;
      count++;
      raw += on[c];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
        const k = yy * cols + xx;
        if (closed[k] && seen[k] < 0) {
          seen[k] = s;
          stack.push(k);
        }
      }
    }
    // Shave edges that are mostly empty: a painted page border or footer can touch a picture
    // and drag its box across the text.
    for (let again = true; again;) {
      again = false;
      const fillOf = (ax: number, ay: number, bx: number, by: number) => {
        let k = 0;
        for (let y = ay; y <= by; y++)
          for (let x = ax; x <= bx; x++) k += on[y * cols + x];
        return k / ((bx - ax + 1) * (by - ay + 1));
      };
      if (x1 > x0 && fillOf(x0, y0, x0, y1) < SHAVE) {
        x0++;
        again = true;
      }
      if (x1 > x0 && fillOf(x1, y0, x1, y1) < SHAVE) {
        x1--;
        again = true;
      }
      if (y1 > y0 && fillOf(x0, y0, x1, y0) < SHAVE) {
        y0++;
        again = true;
      }
      if (y1 > y0 && fillOf(x0, y1, x1, y1) < SHAVE) {
        y1--;
        again = true;
      }
    }
    raw = 0;
    count = 0;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        raw += on[y * cols + x];
        count += closed[y * cols + x];
      }
    const w = (x1 - x0 + 1) / cols;
    const h = (y1 - y0 + 1) / rows;
    const area = (x1 - x0 + 1) * (y1 - y0 + 1);
    if (w < MIN_W || h < MIN_H || w * h < MIN_AREA) continue;
    // A long thin band is a page border or footer, not a picture.
    if (w / h > 4 || h / w > 5) continue;
    // A picture fills much of its box; a ruled table or a frame line does not.
    const fill = raw / area;
    if (count / area < 0.3 || fill < 0.18) continue;
    boxes.push({ box: { x: x0 / cols, y: y0 / rows, w, h }, fill });
  }
  // Art cells inside a box: how much picture a crop keeps.
  const artIn = (b: Box) => {
    let k = 0;
    const xa = Math.max(0, Math.floor(b.x * cols));
    const xb = Math.min(cols, Math.ceil((b.x + b.w) * cols));
    const ya = Math.max(0, Math.floor(b.y * rows));
    const yb = Math.min(rows, Math.ceil((b.y + b.h) * rows));
    for (let y = ya; y < yb; y++)
      for (let x = xa; x < xb; x++) k += on[y * cols + x];
    return k;
  };
  return boxes
    .map(({ box }) => ({
      box: words.length ? avoidText(box, words, artIn) : box,
    }))
    .sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h)
    .map(({ box: b }) => {
      const x = Math.max(0, b.x - PAD);
      const y = Math.max(0, b.y - PAD);
      return {
        x,
        y,
        w: Math.min(1, b.x + b.w + PAD) - x,
        h: Math.min(1, b.y + b.h + PAD) - y,
      };
    });
}

/** Turn off the cells that words sit on. Only real words count: an OCR layer reads specks in a
 * painting as one- or two-letter "words", and those must not punch holes in the art. */
const isWord = (t: LayerItem) =>
  (t.str.match(/[A-Za-z]/g)?.length ?? 0) >= 3 && t.h <= 0.05 && t.w <= 0.6;

function clearText(
  on: Uint8Array,
  cols: number,
  rows: number,
  text: readonly LayerItem[],
) {
  for (const t of text) {
    const x0 = Math.max(0, Math.floor(t.x * cols));
    const x1 = Math.min(cols - 1, Math.floor((t.x + t.w) * cols));
    const y0 = Math.max(0, Math.floor(t.y * rows));
    const y1 = Math.min(rows - 1, Math.floor((t.y + t.h) * rows));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) on[y * cols + x] = 0;
  }
}

/**
 * Books often print a heading and a paragraph over a corner of the art. When a block of
 * words sits inside a picture's box, cut the box back to the side without them, as long as
 * most of the picture stays. A short label (an item's name beside its drawing) is left in.
 */
export function avoidText(
  box: Box,
  words: readonly LayerItem[],
  artIn: (b: Box) => number = (b) => b.w * b.h,
): Box {
  const whole = artIn(box);
  let b = box;
  for (let round = 0; round < 2; round++) {
    const inside = words.filter((t) => {
      const cx = t.x + t.w / 2;
      const cy = t.y + t.h / 2;
      return cx > b.x && cx < b.x + b.w && cy > b.y && cy < b.y + b.h;
    });
    const lines = inLines(inside);
    if (lines.length < 8) break;
    const gap = 0.005;
    const minX = Math.min(...lines.map((t) => t.x)) - gap;
    const maxX = Math.max(...lines.map((t) => t.x + t.w)) + gap;
    const minY = Math.min(...lines.map((t) => t.y)) - gap;
    const maxY = Math.max(...lines.map((t) => t.y + t.h)) + gap;
    const options: Box[] = [
      { ...b, w: minX - b.x },
      { ...b, h: minY - b.y },
      { ...b, x: maxX, w: b.x + b.w - maxX },
      { ...b, y: maxY, h: b.y + b.h - maxY },
    ].filter((o) => o.w > 0 && o.h > 0);
    // Keep the side with the most picture on it.
    const best = options.sort((p, q) => artIn(q) - artIn(p))[0];
    if (!best || artIn(best) < whole * 0.5 || best.w < MIN_W || best.h < MIN_H)
      break;
    b = best;
  }
  return b;
}

/**
 * Words that sit in a line of text: a neighbour right beside them and more along the line.
 * OCR layers read specks in a painting as scattered "words"; real print comes in lines.
 */
export function inLines(words: readonly LayerItem[]): LayerItem[] {
  return words.filter((a) => {
    const cy = a.y + a.h / 2;
    let close = 0;
    let row = 0;
    for (const b of words) {
      if (b === a) continue;
      if (Math.abs(b.y + b.h / 2 - cy) > Math.min(a.h, b.h) / 2) continue;
      const gap = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
      if (gap < 0.03) close++;
      if (gap < 0.15) row++;
    }
    // A neighbour right beside it, and a third word along the same line.
    return close >= 1 && row >= 2;
  });
}
