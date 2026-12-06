// Automatic import (T-12.09.14): find every entry on a page from the PDF's text layer,
// and decide which reviewed entries can be filed without the DM. Pure, so the browser
// runner and the accuracy benchmark make the same calls.

import type { LayerItem } from "./layer-text";
import type { Box } from "./ocr";
import { isItemTypeLine } from "./parse-item";
import { isLevelLine, isNameLine } from "./parse-spell";

type Row = {
  items: LayerItem[];
  text: string;
  top: number;
  bottom: number;
  left: number;
  right: number;
};

/** Items grouped into rows (same vertical centre), top to bottom. */
function rowsOf(items: LayerItem[]): Row[] {
  const sorted = [...items].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  const rows: LayerItem[][] = [];
  for (const it of sorted) {
    const row = rows[rows.length - 1];
    const cy = it.y + it.h / 2;
    if (
      row &&
      Math.abs(row[0].y + row[0].h / 2 - cy) < Math.min(row[0].h, it.h) / 2
    )
      row.push(it);
    else rows.push([it]);
  }
  return rows.map((r) => ({
    items: r,
    text: r
      .sort((a, b) => a.x - b.x)
      .map((i) => i.str.trim())
      .join(" ")
      .replace(/\s+/g, " "),
    top: Math.min(...r.map((i) => i.y)),
    bottom: Math.max(...r.map((i) => i.y + i.h)),
    left: Math.min(...r.map((i) => i.x)),
    right: Math.max(...r.map((i) => i.x + i.w)),
  }));
}

export type FoundEntry = { name: string; boxes: Box[] };

/**
 * Spells on one page: a name line over a level line starts each one, and it runs to the
 * next start or the end of its column. Text above the first start continues the entry
 * from the column (or page) before; it comes back as `lead`, in reading order.
 */
export function findSpellsOnPage(items: LayerItem[]) {
  return findEntriesOnPage(items, "spell");
}

/** The line under an entry's name that marks its kind. */
const HEADER = { spell: isLevelLine, item: isItemTypeLine };

/** Spells or magic items on one page, the same way (see findSpellsOnPage). A name may
 * wrap onto a second line. */
export function findEntriesOnPage(
  items: LayerItem[],
  kind: "spell" | "item",
): {
  lead: Box[];
  entries: FoundEntry[];
} {
  // Page furniture: a short line in the top or bottom margin ("CHAPTER 7 | SPELLS 239").
  const furniture = new Set(
    rowsOf(items.filter((i) => i.str.trim()))
      .filter((r) => (r.top > 0.93 || r.bottom < 0.06) && r.text.length < 60)
      .flatMap((r) => r.items),
  );
  const text = items.filter((i) => i.str.trim() && !furniture.has(i));
  const columns = [
    text.filter((i) => i.x + i.w / 2 < 0.5),
    text.filter((i) => i.x + i.w / 2 >= 0.5),
  ];
  const lead: Box[] = [];
  const entries: FoundEntry[] = [];
  const pad = 0.004;
  for (const col of columns) {
    const rows = rowsOf(col);
    if (!rows.length) continue;
    const left = Math.min(...rows.map((r) => r.left)) - pad;
    const right = Math.max(...rows.map((r) => r.right)) + pad;
    const box = (a: number, b: number): Box => ({
      x: Math.max(0, left),
      y: Math.max(0, rows[a].top - pad),
      w: Math.min(1, right) - Math.max(0, left),
      h: rows[b].bottom + pad - Math.max(0, rows[a].top - pad),
    });
    const starts: number[] = [];
    const header = HEADER[kind];
    for (let j = 0; j + 1 < rows.length; j++) {
      if (!isNameLine(rows[j].text)) continue;
      if (header(rows[j + 1].text)) starts.push(j++);
      else if (
        j + 2 < rows.length &&
        isNameLine(rows[j + 1].text) &&
        header(rows[j + 2].text)
      ) {
        starts.push(j);
        j += 2;
      }
    }
    const first = starts[0] ?? rows.length;
    if (first > 0) {
      const b = box(0, first - 1);
      if (entries.length) entries[entries.length - 1].boxes.push(b);
      else lead.push(b);
    }
    starts.forEach((a, k) =>
      entries.push({
        name: header(rows[a + 1]?.text ?? "")
          ? rows[a].text
          : `${rows[a].text} ${rows[a + 1].text}`,
        boxes: [box(a, (starts[k + 1] ?? rows.length) - 1)],
      }),
    );
  }
  return { lead, entries };
}

/** Numbers and dice in a text, in order. */
export const numbersIn = (t: string) =>
  (t.match(/\d+d\d+|\d+/g) ?? []).join(" ");

/**
 * Whether a reviewed entry can be filed without the DM: nothing is left to check, and
 * its numbers are proven, either by another printing (the SRD) or by two independent
 * reads (the OCR and the PDF's text layer) agreeing on every number in the text.
 */
export function canFileAlone(r: {
  openIssues: number;
  checkedAgainstReference: boolean;
  readsAgree: boolean | null;
}): { ok: boolean; why?: string } {
  if (r.openIssues) return { ok: false, why: "Needs a check" };
  if (r.checkedAgainstReference) return { ok: true };
  if (r.readsAgree === true) return { ok: true };
  return {
    ok: false,
    why:
      r.readsAgree === null
        ? "Only one read of the page; a number couldn't be proven"
        : "The two reads disagree on a number in the text",
  };
}

/**
 * Whether the numbers in an entry's text are proven by two independent reads: the
 * PDF's text layer and an OCR pass (the first, or the sharper one). OCR passes share
 * their misses, so two of them agreeing proves nothing. When the chosen text isn't
 * proven but an OCR read agrees with the layer, that read's text is the one to keep.
 */
export function proveText<T>(
  chosen: T,
  reads: { ocr: T | null; sharp: T | null; layer: T | null },
  text: (t: T) => string,
): { take: T; proven: boolean } {
  if (!reads.layer) return { take: chosen, proven: false };
  const layer = numbersIn(text(reads.layer));
  const ocrs = [reads.ocr, reads.sharp].filter((r): r is T => r !== null);
  const n = numbersIn(text(chosen));
  if (n === layer && ocrs.some((r) => numbersIn(text(r)) === n))
    return { take: chosen, proven: true };
  const agreeing = ocrs.find((r) => numbersIn(text(r)) === layer);
  return agreeing
    ? { take: agreeing, proven: true }
    : { take: chosen, proven: false };
}
