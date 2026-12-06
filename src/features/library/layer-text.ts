// The PDF's own text layer as a second read of a selection. Scanned books often carry an
// invisible OCR layer made from the original high-resolution scan; where it agrees with
// our OCR, a value is confirmed, and where our OCR failed a check it can supply the value.
// Pure: positions are page fractions, so the browser (pdf.js) and the benchmark
// (pdftotext) feed it the same way.

import type { Box } from "./ocr";

/** One run of text with its box as page fractions (top-left origin). */
export type LayerItem = {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

/** Text of the items whose centre lies inside the box, as lines in reading order. */
export function linesInBox(items: LayerItem[], box: Box): string {
  const inside = items.filter((it) => {
    const cx = it.x + it.w / 2;
    const cy = it.y + it.h / 2;
    return (
      it.str.trim() &&
      cx >= box.x &&
      cx <= box.x + box.w &&
      cy >= box.y &&
      cy <= box.y + box.h
    );
  });
  // Group into rows: items whose vertical centres are within half a line height.
  inside.sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  const rows: LayerItem[][] = [];
  for (const it of inside) {
    const row = rows[rows.length - 1];
    const cy = it.y + it.h / 2;
    if (row) {
      const r = row[0];
      if (Math.abs(r.y + r.h / 2 - cy) < Math.min(r.h, it.h) / 2) {
        row.push(it);
        continue;
      }
    }
    rows.push([it]);
  }
  return rows
    .map((r) =>
      r
        .sort((a, b) => a.x - b.x)
        .map((it) => it.str.trim())
        .join(" ")
        .replace(/\s+/g, " "),
    )
    .join("\n");
}

/**
 * Whether the layer read is usable: it names the same creature as our OCR and agrees
 * with it on most values both reads have. A garbage layer (some scans carry one) fails.
 */
export function layerAgrees(
  agree: number,
  both: number,
  sameName: boolean,
): boolean {
  return sameName && both >= 4 && agree / both >= 0.6;
}

/** Tesseract's line boxes as text-layer items, for a page with no text layer of its own
 * (a photographed or scanned book). Positions become page fractions. */
export function ocrLines(
  blocks:
    | {
        paragraphs: {
          lines: {
            text: string;
            bbox: { x0: number; y0: number; x1: number; y1: number };
          }[];
        }[];
      }[]
    | null
    | undefined,
  width: number,
  height: number,
  /** Where this image sits on the page, when it is one column of it. */
  offset = { x: 0, pageWidth: width },
): LayerItem[] {
  const out: LayerItem[] = [];
  for (const b of blocks ?? [])
    for (const p of b.paragraphs)
      for (const l of p.lines) {
        const str = l.text.replace(/\s+/g, " ").trim();
        if (!str) continue;
        out.push({
          str,
          x: (l.bbox.x0 + offset.x) / offset.pageWidth,
          y: l.bbox.y0 / height,
          w: (l.bbox.x1 - l.bbox.x0) / offset.pageWidth,
          h: (l.bbox.y1 - l.bbox.y0) / height,
        });
      }
  return out;
}
