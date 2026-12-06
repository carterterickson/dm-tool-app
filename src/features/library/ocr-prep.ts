// Cleans a cropped stat block before OCR. Pure (grayscale arrays), so the browser and
// the accuracy benchmark run exactly the same steps.
//  1. Erase ruled lines: the coloured rule under "ACTIONS" and the box frame make OCR
//     read headings as junk ("ACUONSSRFSCTT"). Text never forms a long unbroken run.
//  2. Split two-column blocks at their gutter, so OCR doesn't interleave the columns.

import type { Gray } from "./find-blocks";

function median(data: Uint8Array | Uint8ClampedArray): number {
  const hist = new Array(256).fill(0);
  for (let i = 0; i < data.length; i += 7) hist[data[i]]++;
  const half = hist.reduce((a, b) => a + b, 0) / 2;
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= half) return v;
  }
  return 255;
}

/** Erase horizontal and vertical runs of ink longer than `share` of the width/height. */
export function eraseRules(img: Gray, share = 0.3): Gray {
  const { width: W, height: H } = img;
  const data = new Uint8Array(img.data);
  const bg = median(data);
  const ink = (v: number) => v < bg - 30;
  const hMin = Math.round(share * W);
  const vMin = Math.round(share * H);
  const kill: number[] = [];
  for (let y = 0; y < H; y++) {
    let start = -1;
    for (let x = 0; x <= W; x++) {
      const on = x < W && ink(data[y * W + x]);
      if (on && start < 0) start = x;
      if (!on && start >= 0) {
        if (x - start >= hMin)
          for (let k = start; k < x; k++) kill.push(y * W + k);
        start = -1;
      }
    }
  }
  for (let x = 0; x < W; x++) {
    let start = -1;
    for (let y = 0; y <= H; y++) {
      const on = y < H && ink(data[y * W + x]);
      if (on && start < 0) start = y;
      if (!on && start >= 0) {
        if (y - start >= vMin)
          for (let k = start; k < y; k++) kill.push(k * W + x);
        start = -1;
      }
    }
  }
  for (const i of kill) data[i] = bg;
  return { data, width: W, height: H };
}

/**
 * Where a two-column block splits, as a column index, or null for one column.
 * The gutter is an ink-free vertical band near the middle that runs the full height
 * (after rules are erased); single-column text crosses the middle on most lines.
 */
export function findGutter(img: Gray): number | null {
  const { data, width: W, height: H } = img;
  const bg = median(data);
  const inkCols = new Array(W).fill(0);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) if (data[y * W + x] < bg - 60) inkCols[x]++;
  const lo = Math.round(0.3 * W);
  const hi = Math.round(0.7 * W);
  const allowed = Math.max(2, Math.round(0.002 * H)); // a few specks of noise
  let best: [number, number] | null = null;
  let start = -1;
  for (let x = lo; x <= hi; x++) {
    const clear = x < hi && inkCols[x] <= allowed;
    if (clear && start < 0) start = x;
    if (!clear && start >= 0) {
      if (!best || x - start > best[1] - best[0]) best = [start, x];
      start = -1;
    }
  }
  if (!best || best[1] - best[0] < Math.max(6, Math.round(0.01 * W)))
    return null;
  // Both sides must hold real text.
  const left = inkCols.slice(0, best[0]).reduce((a, b) => a + b, 0);
  const right = inkCols.slice(best[1]).reduce((a, b) => a + b, 0);
  if (left < 0.1 * (left + right) || right < 0.1 * (left + right)) return null;
  return Math.round((best[0] + best[1]) / 2);
}

function slice(img: Gray, x0: number, x1: number): Gray {
  const w = x1 - x0;
  const data = new Uint8Array(w * img.height);
  for (let y = 0; y < img.height; y++)
    data.set(img.data.subarray(y * img.width + x0, y * img.width + x1), y * w);
  return { data, width: w, height: img.height };
}

/**
 * The image(s) to OCR, in reading order. Only a box wider than one page column
 * (`wide`) is split, since a narrow block's ability table has gaps of its own.
 */
export function prepareForOcr(img: Gray, wide: boolean): Gray[] {
  const clean = eraseRules(img);
  const g = wide ? findGutter(clean) : null;
  return g === null
    ? [clean]
    : [slice(clean, 0, g), slice(clean, g, clean.width)];
}

/** Where a two-column page splits: the column near the middle with the least ink. A
 * photographed page has art and curl, so no band need be fully clear. */
export function pageGutter(img: Gray): number {
  const { data, width: W, height: H } = img;
  const bg = median(data);
  let best = Math.round(W / 2);
  let bestInk = Infinity;
  for (let x = Math.round(0.42 * W); x <= Math.round(0.58 * W); x++) {
    let ink = 0;
    for (let y = Math.round(0.05 * H); y < Math.round(0.95 * H); y++)
      if (data[y * W + x] < bg - 60) ink++;
    if (ink < bestInk) [best, bestInk] = [x, ink];
  }
  return best;
}
