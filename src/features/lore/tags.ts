// Tag colors (T-01.06.03). Each tag gets a stable color from its name, so the same tag
// looks the same on every page without storing anything. Colors are CSS classes that mix a
// hue into the surface and text tokens, so they hold up in light and dark mode.

export const TAG_HUES = 8;

/** Lowercase, trimmed, inner spaces as dashes: how tags are compared and stored. */
export function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase().replace(/^#+/, "").replace(/\s+/g, "-");
}

/** A stable 0..TAG_HUES-1 bucket for a tag (FNV-1a over its normalized name). */
export function tagHue(tag: string): number {
  let h = 0x811c9dc5;
  for (const ch of normalizeTag(tag)) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % TAG_HUES;
}

/** Class names for a tag chip. */
export function tagClass(tag: string): string {
  return `tag-chip tag-c${tagHue(tag)}`;
}
