// Remember page helpers (Verdigris redesign). Pure, so they are unit-tested.
import { plainText } from "@/lib/markdown";

type SessionLike = { number: number; status: string; recap: string };

const PLACEHOLDER = /_Add [^_]*_/g;

/**
 * A one-paragraph summary for a recap card: the "What happened" part when the recap
 * uses the three-part template, otherwise the first paragraph with text.
 */
export function recapSummary(md: string): string {
  const clean = md.replace(PLACEHOLDER, "");
  const what = clean.match(/\*\*What happened\.\*\*\s*([\s\S]*?)(?=\n\s*\*\*[A-Z][^*]{0,40}\.\*\*|$)/);
  const para = what?.[1] ?? clean.split(/\n\s*\n/).find((p) => plainText(p).trim()) ?? "";
  return plainText(para).replace(/\s+/g, " ").trim();
}

/** "Nov 28" from a "2026-11-28" play date; empty when there is none. */
export function shortDate(d: string | null | undefined): string {
  if (!d) return "";
  const t = new Date(`${d.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(t.getTime())) return "";
  return t.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/**
 * Split sessions (any order) into the latest played one, the earlier played ones
 * (newest first), and the next one to run (lowest number not yet played).
 */
export function rememberTimeline<T extends SessionLike>(sessions: T[]) {
  const desc = [...sessions].sort((a, b) => b.number - a.number);
  const played = desc.filter((s) => s.status === "played" || s.status === "live" || s.recap.trim());
  const upcoming = desc.filter((s) => !played.includes(s));
  const latest = played[0] ?? null;
  const next = upcoming.filter((s) => !latest || s.number > latest.number).at(-1) ?? null;
  return { latest, earlier: played.slice(1), next };
}
