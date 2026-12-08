// Reputation and renown (F-07.07). Pure, so it is unit-tested.

export const MIN = -10;
export const MAX = 10;

export const TIERS = [
  { min: -10, label: "Enemies", tone: "bad" },
  { min: -5, label: "Distrusted", tone: "warn" },
  { min: -1, label: "Unknown", tone: "muted" },
  { min: 2, label: "Known", tone: "muted" },
  { min: 5, label: "Respected", tone: "good" },
  { min: 8, label: "Champions", tone: "accent" },
] as const;

export type Tier = (typeof TIERS)[number];

export const clamp = (n: number) => Math.max(MIN, Math.min(MAX, Math.round(n)));

export function tierOf(score: number): Tier {
  let t: Tier = TIERS[0];
  for (const x of TIERS) if (score >= x.min) t = x;
  return t;
}

export type Perk = { at: number; text: string };

/** Perk lines: "5 | Free lodging" or "-6 | Shot on sight". */
export function parsePerks(text: string | undefined): Perk[] {
  return (text ?? "")
    .split("\n")
    .map((l) => l.trim().match(/^([+-−]?\d{1,2})\s*[|:]\s*(.+)$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => ({ at: Number(m[1].replace("−", "-")), text: m[2].trim() }))
    .sort((a, b) => a.at - b.at);
}

/** Perks in effect now (positive perks at or below a positive score, negative ones at or above a negative score) and the next one up. */
export function perksAt(score: number, perks: Perk[]): { active: Perk[]; next: Perk | null } {
  const active = perks.filter((p) => (p.at > 0 ? score >= p.at : p.at < 0 ? score <= p.at : false));
  const next = perks.find((p) => p.at > score && p.at > 0) ?? null;
  return { active, next };
}

export type Track = { id: string; name: string; fields: Record<string, string> };
export type Consequence = { id: string; name: string; status: string; fields: Record<string, string> };
export type Suggestion = { track: Track; consequence: Consequence; by: number };

export const appliedIds = (t: Track) => new Set((t.fields.applied ?? "").split(/[,\s]+/).filter(Boolean));

/**
 * Suggested changes from consequences (T-07.07.02): a consequence that affects a tracked
 * faction or region and says how it moves the party's standing, not yet applied or dismissed.
 */
export function suggestions(tracks: Track[], consequences: Consequence[]): Suggestion[] {
  const byTarget = new Map(tracks.filter((t) => t.fields.toward).map((t) => [t.fields.toward, t]));
  const out: Suggestion[] = [];
  for (const c of consequences) {
    if (c.status === "dropped") continue;
    const by = Number((c.fields.renown ?? "").replace("−", "-"));
    if (!by) continue;
    const t = byTarget.get(c.fields.affects ?? "");
    if (!t || appliedIds(t).has(c.id)) continue;
    out.push({ track: t, consequence: c, by });
  }
  return out;
}

/** New field values after a change: score, a log line, and the consequence marked as handled. */
export function applyChange(t: Track, by: number, note: string, consequenceId?: string): Record<string, string> {
  const before = Number(t.fields.score) || 0;
  const score = clamp(before + by);
  const line = `${by > 0 ? "+" : ""}${by}${note ? `: ${note}` : ""} (now ${score}, ${tierOf(score).label.toLowerCase()})`;
  const applied = appliedIds(t);
  if (consequenceId) applied.add(consequenceId);
  return {
    score: String(score),
    log: [line, ...(t.fields.log ?? "").split("\n").filter(Boolean)].slice(0, 50).join("\n"),
    applied: [...applied].join(","),
  };
}

// Attitude toward the party follows renown (T-01.05.06). A DM-set attitude stays put
// until the score crosses into another band, then the band's attitude replaces it.
export const ATTITUDES = ["hostile", "wary", "neutral", "friendly", "allied"] as const;
export type Attitude = (typeof ATTITUDES)[number];

export function attitudeFor(score: number): Attitude {
  if (score <= -6) return "hostile";
  if (score <= -2) return "wary";
  if (score <= 1) return "neutral";
  if (score <= 4) return "friendly";
  return "allied";
}

/** The new attitude when a change crosses a band, else null. */
export function attitudeShift(before: number, after: number, current: string | undefined): Attitude | null {
  const from = attitudeFor(before);
  const to = attitudeFor(after);
  if (from === to || current === to) return null;
  return to;
}

/** Prepend one line to an attitude history: "wary → hostile: Freed the prisoners (12th of Highsun)". */
export function logAttitude(log: string | undefined, from: string | undefined, to: string, why: string): string {
  const line = `${from || "unset"} → ${to}${why ? `: ${why}` : ""}`;
  return [line, ...(log ?? "").split("\n").filter(Boolean)].slice(0, 30).join("\n");
}

/** One change made on its own after a session (Carter's pick A, Dec 7): why, plus Undo or Change. */
export type AutoChange = { id: string; trackId: string; name: string; by: number; why: string; state: "auto" | "undone" | "changed"; now?: number };
export type AutoRenown = {
  at: string;
  session: number;
  changes: AutoChange[];
  /** "running" while the run is in progress (a claim); a run older than a few minutes can be resumed. */
  state?: "running" | "done";
  /** The AI's judged changes, saved before they're applied so a resumed run never asks or applies twice. */
  pending?: { trackId: string; name: string; by: number; why: string }[];
  aiDone?: boolean;
};

/** Keep a saved auto-renown record only if it is well formed. */
export function readAutoRenown(raw: unknown): AutoRenown | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.at !== "string" || typeof r.session !== "number") return null;
  const changes = (Array.isArray(r.changes) ? r.changes : [])
    .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
    .map((c) => ({
      id: String(c.id ?? ""),
      trackId: String(c.trackId ?? ""),
      name: String(c.name ?? "").slice(0, 200),
      by: Number(c.by) || 0,
      why: String(c.why ?? "").slice(0, 300),
      state: (["auto", "undone", "changed"].includes(String(c.state)) ? c.state : "auto") as AutoChange["state"],
      ...(typeof c.now === "number" ? { now: c.now } : {}),
    }))
    .filter((c) => c.id && c.trackId && c.by);
  const pending = (Array.isArray(r.pending) ? r.pending : [])
    .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
    .map((c) => ({ trackId: String(c.trackId ?? ""), name: String(c.name ?? "").slice(0, 200), by: Number(c.by) || 0, why: String(c.why ?? "").slice(0, 300) }))
    .filter((c) => c.trackId && c.by)
    .slice(0, 8);
  return {
    at: r.at,
    session: r.session,
    changes,
    // Records saved before states existed were only written once finished.
    state: r.state === "running" ? "running" : "done",
    ...(pending.length ? { pending } : {}),
    ...(r.aiDone === true ? { aiDone: true } : {}),
  };
}

/** What a change counts as now: its first move, or what Change set it to, or nothing once undone. */
export const netOf = (c: AutoChange) => (c.state === "undone" ? 0 : c.state === "changed" ? (c.now ?? c.by) : c.by);

/** "+1 after session 3" */
export const autoLine = (c: AutoChange, session: number) => `${netOf(c) > 0 ? "+" : ""}${netOf(c)} after session ${session}`;
