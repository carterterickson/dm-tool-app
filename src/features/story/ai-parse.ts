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

export type Truth = "true" | "partly" | "false";

/**
 * One AI rumor option ("Old Pell dives the chapel for coin | partly") → the words a local says and
 * whether it's true. The truth also counts when it's in brackets at the end, like "(false)".
 */
export function parseRumor(o: string): { text: string; truth: Truth } {
  const s = o.trim();
  const word = "(true|partly(?: true)?|partially(?: true)?|half(?:-true)?|false)";
  const m = s.match(new RegExp(`^([\\s\\S]+?)\\s*\\|\\s*${word}\\b[^|]*$`, "i")) ?? s.match(new RegExp(`^([\\s\\S]+?)\\s*[([]\\s*${word}[^)\\]]*[)\\]]\\s*$`, "i"));
  const text = (m ? m[1] : s).trim().replace(/^["“]|["”]$/g, "").trim();
  const t = (m?.[2] ?? "").toLowerCase();
  return { text, truth: t.startsWith("false") ? "false" : t.startsWith("part") || t.startsWith("half") ? "partly" : "true" };
}
