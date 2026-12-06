// Matches pictures found on a book page to the entries read from the same pages. Pure.
//
// Books put a creature's or item's art beside its text: on the same page, or on the page
// just before when the art fills a page. So a picture goes to the nearest entry on its own
// page, or else to the first entry on the next page, or else it stands alone.

import type { Box } from "./ocr";

export type PlacedEntry<T> = { page: number; box: Box; ref: T; name: string };
export type FoundArt = { page: number; box: Box };
/** `entry` gets the picture; `name` titles it (the nearest entry, even one that already has art). */
export type ArtMatch<T> = {
  art: FoundArt;
  entry: PlacedEntry<T> | null;
  name: string | null;
};

const centre = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** Distance from a picture to an entry on the same page. Same column counts double. */
function distance(a: Box, e: Box): number {
  const ca = centre(a);
  const ce = centre(e);
  const overlapX = Math.min(a.x + a.w, e.x + e.w) - Math.max(a.x, e.x);
  const dx = overlapX > 0 ? 0 : Math.abs(ca.x - ce.x);
  // Gap between the boxes' edges vertically (0 when they overlap).
  const dy = Math.max(0, Math.max(a.y, e.y) - Math.min(a.y + a.h, e.y + e.h));
  return dy + dx * 2;
}

/**
 * Match every picture on `page` to an entry. `entries` holds the entries read on this page
 * and the next one. An entry takes at most one picture, the closest; `taken` lists entries
 * that already have one (from an earlier page) and is updated.
 */
export function matchArt<T>(
  page: number,
  art: readonly Box[],
  entries: readonly PlacedEntry<T>[],
  taken: Set<T>,
): ArtMatch<T>[] {
  const here = entries.filter((e) => e.page === page);
  const next = entries
    .filter((e) => e.page === page + 1)
    .sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
  // Biggest picture first: it is the entry's main art.
  const order = [...art].sort((a, b) => b.w * b.h - a.w * a.h);
  const out: ArtMatch<T>[] = [];
  for (const box of order) {
    const found = { page, box };
    const nearest = (list: PlacedEntry<T>[]) =>
      list.length
        ? list.reduce((best, e) =>
            distance(box, e.box) < distance(box, best.box) ? e : best,
          )
        : null;
    const free = here.filter((e) => !taken.has(e.ref));
    let pick: PlacedEntry<T> | null = null;
    if (free.length) pick = nearest(free);
    else if (!here.length) pick = next.find((e) => !taken.has(e.ref)) ?? null;
    if (pick) taken.add(pick.ref);
    out.push({
      art: found,
      entry: pick,
      name: pick?.name ?? nearest(here)?.name ?? next[0]?.name ?? null,
    });
  }
  return out;
}

/** A name for a picture: its entry's name, or the book and page when it stands alone. */
export function artTitle(
  entryName: string | null,
  book: string,
  page: number | null,
  pdfPage: number,
  n: number,
): string {
  const base =
    entryName?.trim() || `${book.trim() || "Book"}, page ${page ?? pdfPage}`;
  return (n > 1 ? `${base} (${n})` : base).slice(0, 200);
}
