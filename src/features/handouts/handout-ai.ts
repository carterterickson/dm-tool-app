// AI handout rewrites (note #430). Pure, so it is unit-tested.

/**
 * One AI handout option → the DM's one-line gist (what this version says) and the handout text.
 * The AI writes the gist, a line with only ---, then the text. Without the line, it's all text.
 */
export function splitHandout(o: string): { gist: string; body: string } {
  const m = o.match(/^\s*([^\n]{1,200})\n\s*-{3,}\s*\n([\s\S]+)$/);
  if (!m) return { gist: "", body: o.trim() };
  return { gist: m[1].replace(/^(gist|summary|dm):\s*/i, "").trim(), body: m[2].trim() };
}
