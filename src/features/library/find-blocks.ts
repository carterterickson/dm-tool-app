// Finds framed stat blocks on a rendered book page. Pure: works on a grayscale pixel
// array, so it runs in the browser (canvas) and in Node (the accuracy benchmark).
// Book stat blocks sit in a box with thin ruled edges. We look for long thin vertical
// lines, pair a left edge with a right edge that spans the same rows, and return the box.

import type { Box } from "./ocr";

type Segment = { x: number; y0: number; y1: number };

/** Grayscale (0..255), row-major, width*height. */
export type Gray = {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
};

export function toGray(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Gray {
  const data = new Uint8Array(width * height);
  for (let i = 0, j = 0; j < data.length; i += 4, j++) {
    data[j] = (rgba[i] * 299 + rgba[i + 1] * 587 + rgba[i + 2] * 114) / 1000;
  }
  return { data, width, height };
}

/**
 * Candidate stat block boxes as page fractions, top to bottom, left to right.
 * Runs a strict pass (thin ruled lines) and a loose pass (frames with a drop shadow or
 * partly hidden by art) and keeps every distinct box. Candidates can include quote
 * boxes and sidebars; the caller confirms each by reading it (AC and HP present).
 */
export function findBlocks(img: Gray): Box[] {
  const all = [...pass(img, false), ...pass(img, true)];
  const out: Box[] = [];
  for (const b of all) if (!out.some((o) => iou(o, b) > 0.85)) out.push(b);
  // The loose pass can bridge the gap between two stacked boxes; drop such a merger.
  const kept = out.filter(
    (b) => out.filter((o) => o !== b && inside(o, b) > 0.9).length < 2,
  );
  return kept.sort((a, b) => a.y - b.y || a.x - b.x);
}

/** Share of a's area that lies inside b. */
function inside(a: Box, b: Box): number {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return (x * y) / (a.w * a.h);
}

export function iou(a: Box, b: Box): number {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const i = x * y;
  return i / (a.w * a.h + b.w * b.h - i);
}

function pass(
  img: Gray,
  loose: boolean,
  minHeight = 0.08,
  minWidth = 0.25,
): Box[] {
  const { data, width: W, height: H } = img;
  // A line pixel is darker than the pixels a few columns to each side. The offset grows
  // with resolution so a 2-3 px ruled line still counts.
  const d = Math.max(3, Math.round(W / 300));
  const contrast = 18;
  const minLen = Math.round(minHeight * H);
  const gap = Math.max(4, Math.round(H / 250));

  const raw: Segment[] = [];
  for (let x = d; x < W - d; x++) {
    let start = -1;
    let miss = 0;
    for (let y = 0; y <= H; y++) {
      let on = false;
      if (y < H) {
        // 1 px wobble: accept a line pixel at x-1, x or x+1.
        for (let dx = -1; dx <= 1 && !on; dx++) {
          const xx = x + dx;
          if (xx - d < 0 || xx + d >= W) continue;
          const p = data[y * W + xx];
          const l = data[y * W + xx - d];
          const r = data[y * W + xx + d];
          // Strict: darker than both sides. Loose: darker than one side and no lighter
          // than the other (a drop shadow beside the frame is dark too).
          on = loose
            ? p < Math.max(l, r) - contrast && p <= Math.min(l, r) + 4
            : p < l - contrast && p < r - contrast;
        }
      }
      if (on) {
        if (start < 0) start = y;
        miss = 0;
      } else if (start >= 0) {
        miss++;
        if (miss > gap || y === H) {
          const end = y - miss;
          if (end - start >= minLen) raw.push({ x, y0: start, y1: end });
          start = -1;
          miss = 0;
        }
      }
    }
  }

  // Merge segments on neighbouring columns that cover overlapping rows into one edge.
  raw.sort((a, b) => a.x - b.x || a.y0 - b.y0);
  const edges: Segment[] = [];
  for (const s of raw) {
    // Art behind a frame can hide a stretch of the edge, so bridge gaps up to 6% of the page.
    const bridge = loose ? Math.round(0.06 * H) : gap;
    const e = edges.find(
      (e) => s.x - e.x <= 4 && s.y0 <= e.y1 + bridge && s.y1 >= e.y0 - bridge,
    );
    if (e) {
      e.x = s.x;
      e.y0 = Math.min(e.y0, s.y0);
      e.y1 = Math.max(e.y1, s.y1);
    } else edges.push({ ...s });
  }

  // Pair left and right edges that cover (mostly) the same rows. Art above or below a
  // box can stretch one edge, so the box is the rows both edges share.
  const boxes: { x0: number; x1: number; y0: number; y1: number }[] = [];
  const used = new Set<number>();
  for (let i = 0; i < edges.length; i++) {
    if (used.has(i)) continue;
    const L = edges[i];
    let best = -1;
    for (let j = 0; j < edges.length; j++) {
      if (j === i || used.has(j)) continue;
      const R = edges[j];
      if (R.x - L.x < minWidth * W) continue;
      const overlap = Math.min(L.y1, R.y1) - Math.max(L.y0, R.y0);
      const shorter = Math.min(L.y1 - L.y0, R.y1 - R.y0);
      if (overlap < minLen || overlap < 0.7 * shorter) continue;
      // Nearest matching right edge wins (two boxes side by side).
      if (best < 0 || R.x < edges[best].x) best = j;
    }
    if (best < 0) continue;
    used.add(i);
    used.add(best);
    const R = edges[best];
    boxes.push({
      x0: L.x,
      x1: R.x,
      y0: Math.max(L.y0, R.y0),
      y1: Math.min(L.y1, R.y1),
    });
  }

  // Drop a box that sits inside a bigger one (e.g. the ability table's own rules).
  const outer = boxes.filter(
    (b) =>
      !boxes.some(
        (o) =>
          o !== b &&
          o.x0 <= b.x0 + 2 &&
          o.x1 >= b.x1 - 2 &&
          o.y0 <= b.y0 + 2 &&
          o.y1 >= b.y1 - 2 &&
          (o.x1 - o.x0) * (o.y1 - o.y0) > (b.x1 - b.x0) * (b.y1 - b.y0),
      ),
  );

  // Pad slightly inside the frame so OCR doesn't read the border as "|".
  const pad = d;
  return outer.map((b) => ({
    x: (b.x0 + pad) / W,
    y: Math.max(0, b.y0 - pad) / H,
    w: (b.x1 - b.x0 - 2 * pad) / W,
    h: Math.min(H, b.y1 - b.y0 + 2 * pad) / H,
  }));
}
