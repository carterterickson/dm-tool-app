/**
 * One AI conclusion option ("The keeper is paid to let the light fail — Once they know, …") →
 * its name (the truth the players must figure out) and why it matters, saved as the summary.
 * Splits at the first " — ", " – ", " - " or "|" in the first 200 characters, so a long name still splits.
 */
export function parseConclusion(o: string): { name: string; summary: string } {
  const s = o.trim();
  const m = s.match(/^(.{1,200}?)\s*\|\s*([\s\S]+)$/) ?? s.match(/^(.{1,200}?)\s+[—–-]\s+([\s\S]+)$/);
  const name = (m ? m[1] : s).replace(/[.\s]+$/, "").slice(0, 200);
  const why = (m ? m[2] : "").replace(/^why it matters:\s*/i, "").replace(/\s*\|\s*/g, " ");
  return { name, summary: why.trim().slice(0, 500) };
}
