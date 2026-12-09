/**
 * Framing a picture in the lore banner (crop panel, card #423). The banner is a wide, short frame
 * and the picture covers it (CSS object-fit: cover). A focus of 0 shows the picture's top edge,
 * 100 its bottom edge, the same as CSS object-position's y percentage, so the page and the panel
 * agree at any banner size.
 */

/** Pictures at least this wide for their height are scenes; they centre by default. */
export const WIDE = 1.7;

/** Where a picture sits before the DM frames it: scenes centred, portraits a little high so faces stay in view. */
export function defaultFocus(ratio: number | null): number {
  return ratio !== null && ratio >= WIDE ? 50 : 25;
}

export function clampFocus(f: number): number {
  return Math.min(100, Math.max(0, Math.round(f * 10) / 10));
}

/** The picture's drawn size when it covers a frame of `frameW` x `frameH`, and how much is cut off top + bottom. */
export function cover(ratio: number, frameW: number, frameH: number) {
  if (ratio * frameH >= frameW) return { w: frameH * ratio, h: frameH, overflow: 0 };
  const h = frameW / ratio;
  return { w: frameW, h, overflow: h - frameH };
}

/** Pixels of the picture above the frame for a focus. */
export const offsetFor = (focus: number, overflow: number) => (clampFocus(focus) / 100) * overflow;

/** The focus after dragging the picture `dy` pixels (down is positive) from `start`. */
export function dragFocus(start: number, dy: number, overflow: number): number {
  if (overflow <= 0) return clampFocus(start);
  return clampFocus(start - (dy / overflow) * 100);
}

/** Share of the picture's height cut off above and below the frame, 0 to 1 each. */
export function cutShares(focus: number, overflow: number, pictureH: number) {
  if (pictureH <= 0 || overflow <= 0) return { top: 0, bottom: 0 };
  const top = offsetFor(focus, overflow);
  return { top: top / pictureH, bottom: (overflow - top) / pictureH };
}
