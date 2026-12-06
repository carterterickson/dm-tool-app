// Transcript → recap drafts (F-11.03). Pure, so it is unit-tested.
// The transcript is cut into numbered pieces ([T1], [T2]…) the model must cite, and every
// name it uses is checked against the world's glossary before anything is proposed.

import { z } from "zod";

export const MAX_TRANSCRIPT = 300_000;

/** Strip WebVTT/SRT cue numbers and timestamps; keep speaker labels and words. */
export function cleanTranscript(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/^WEBVTT.*$/m, "")
    .split("\n")
    .filter((l) => !/^\s*\d+\s*$/.test(l) && !/^\s*[\d:.,]+\s*-->\s*[\d:.,]+/.test(l) && !/^NOTE\b/.test(l))
    .map((l) => l.replace(/^\s*\[?\(?\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d+)?\)?\]?\s*/, "").replace(/<\/?v[^>]*>/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type Piece = { ref: string; text: string };

/** Cut the transcript into pieces of about `size` characters on line or sentence breaks. */
export function pieces(text: string, size = 700): Piece[] {
  const units = text
    .split(/\n+/)
    .flatMap((line) => (line.length <= size ? [line] : line.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [line]))
    .map((u) => u.trim())
    .filter(Boolean);
  const out: Piece[] = [];
  let cur = "";
  for (const u of units) {
    if (cur && cur.length + u.length + 1 > size) {
      out.push({ ref: `T${out.length + 1}`, text: cur });
      cur = "";
    }
    cur = cur ? `${cur} ${u}` : u;
  }
  if (cur) out.push({ ref: `T${out.length + 1}`, text: cur });
  return out;
}

export function formatPieces(ps: Piece[]) {
  return ps.map((p) => `[${p.ref}] ${p.text}`).join("\n");
}

const cite = z.array(z.string()).describe("Transcript refs like T12 where this happens.");
export const NEW_TYPES = ["npc", "location", "item", "faction"] as const;

export const extractSchema = z.object({
  recap: z.object({
    where: z.string().describe("One sentence: where the party started."),
    happened: z.string().describe("Two to four sentences: the things that mattered most."),
    now: z.string().describe("One or two sentences: where it ended and the open question."),
  }),
  events: z
    .array(
      z.object({
        kind: z.enum(["moment", "combat", "reveal", "loot", "travel", "deal"]),
        text: z.string().describe("One sentence, past tense."),
        names: z.array(z.string()).describe("In-world names involved, as spoken."),
        cite,
      }),
    )
    .describe("The session's key events in order, at most 15."),
  updates: z
    .array(z.object({ name: z.string().describe("Existing glossary entry this is about."), text: z.string().describe("What changed or was learned, one or two sentences."), cite }))
    .describe("New facts about entries already in the glossary."),
  new_entries: z
    .array(z.object({ name: z.string(), type: z.enum(NEW_TYPES), summary: z.string().describe("One sentence."), cite }))
    .describe("People, places, items or groups that appeared and are NOT in the glossary."),
  secrets_revealed: z.array(z.object({ name: z.string().describe("Glossary secret or clue that came out."), how: z.string(), cite })),
  consequences: z.array(z.object({ text: z.string().describe("Something the party did that should come back later."), cite })),
});
export type Extract = z.infer<typeof extractSchema>;

export type GlossaryEntry = { id: string; name: string; type: string; aliases: string[] };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/^(the|a|an)\s+/, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

export type NameCheck = { name: string; entry?: GlossaryEntry; guess?: GlossaryEntry };

/**
 * Resolve a spoken name to a glossary entry (T-11.03.04). Exact name or alias first, then a
 * first-word match ("Varn" → "Varn the Blacksmith"). A near miss (speech-to-text typo) is
 * returned as a guess, never silently accepted.
 */
export function resolveName(name: string, glossary: GlossaryEntry[]): NameCheck {
  const n = norm(name);
  if (!n) return { name };
  const keys = glossary.map((e) => ({ e, keys: [e.name, ...e.aliases].map(norm).filter(Boolean) }));
  const exact = keys.find((k) => k.keys.includes(n));
  if (exact) return { name, entry: exact.e };
  const first = keys.filter((k) => k.keys.some((x) => x.split(" ")[0] === n && n.length >= 3));
  if (first.length === 1) return { name, entry: first[0].e };
  let best: { e: GlossaryEntry; d: number } | undefined;
  for (const k of keys)
    for (const x of k.keys) {
      const target = n.includes(" ") ? x : x.split(" ")[0];
      const d = distance(n, target);
      if (d <= (n.length >= 8 ? 2 : 1) && n.length >= 4 && (!best || d < best.d)) best = { e: k.e, d };
    }
  return best ? { name, guess: best.e } : { name };
}

/** Every name the model used, checked once each, unresolved ones first. */
export function checkNames(x: Extract, glossary: GlossaryEntry[]): NameCheck[] {
  const all = [
    ...x.events.flatMap((e) => e.names),
    ...x.updates.map((u) => u.name),
    ...x.secrets_revealed.map((s) => s.name),
    ...x.new_entries.map((n) => n.name),
  ];
  const seen = new Map<string, NameCheck>();
  for (const name of all) if (name.trim() && !seen.has(norm(name))) seen.set(norm(name), resolveName(name.trim(), glossary));
  return [...seen.values()].sort((a, b) => Number(!!a.entry) - Number(!!b.entry));
}

/** The quoted transcript text behind a list of refs, for a proposal's citation (max 500 chars). */
export function citeText(refs: string[], ps: Piece[]): string {
  const by = new Map(ps.map((p) => [p.ref, p.text]));
  const parts = [...new Set(refs.map((r) => r.replace(/[[\]\s]/g, "")))].filter((r) => by.has(r));
  if (!parts.length) return "";
  const text = parts.map((r) => `[${r}] ${by.get(r)!.slice(0, 220)}`).join(" … ");
  return `Transcript: ${text}`.slice(0, 500);
}

export type DraftProposal = {
  key: string;
  group: "update" | "new" | "secret" | "consequence";
  kind: "new" | "addition";
  target_id: string | null;
  targetName?: string;
  entity_type: string;
  name: string;
  body: string;
  cite: string;
  /** Unsure: the name didn't match the glossary exactly. */
  flag?: string;
};

/**
 * Turn the extraction into approval-inbox drafts (T-11.03.03). Updates to names that don't
 * resolve become new entries flagged for review; new entries that do resolve become updates.
 */
export function toProposals(x: Extract, glossary: GlossaryEntry[], ps: Piece[], sessionLabel: string): DraftProposal[] {
  const out: DraftProposal[] = [];
  const add = (p: Omit<DraftProposal, "key">) => out.push({ ...p, key: `${p.group}-${out.length}` });
  for (const u of x.updates) {
    const r = resolveName(u.name, glossary);
    const target = r.entry ?? r.guess;
    if (target) add({ group: "update", kind: "addition", target_id: target.id, targetName: target.name, entity_type: target.type, name: "", body: `${sessionLabel}: ${u.text}`, cite: citeText(u.cite, ps), flag: r.entry ? undefined : `Heard "${u.name}". Is it ${target.name}?` });
    else add({ group: "new", kind: "new", target_id: null, entity_type: "npc", name: u.name.trim(), body: u.text, cite: citeText(u.cite, ps), flag: `"${u.name}" isn't in your lore yet.` });
  }
  for (const n of x.new_entries) {
    const r = resolveName(n.name, glossary);
    if (r.entry) add({ group: "update", kind: "addition", target_id: r.entry.id, targetName: r.entry.name, entity_type: r.entry.type, name: "", body: `${sessionLabel}: ${n.summary}`, cite: citeText(n.cite, ps) });
    else add({ group: "new", kind: "new", target_id: null, entity_type: n.type, name: n.name.trim(), body: n.summary, cite: citeText(n.cite, ps), flag: r.guess ? `Close to ${r.guess.name}. Same one?` : undefined });
  }
  for (const s of x.secrets_revealed) {
    const r = resolveName(s.name, glossary);
    const target = r.entry ?? r.guess;
    if (target) add({ group: "secret", kind: "addition", target_id: target.id, targetName: target.name, entity_type: target.type, name: "", body: `Revealed in ${sessionLabel}: ${s.how}`, cite: citeText(s.cite, ps), flag: r.entry ? undefined : `Heard "${s.name}". Is it ${target.name}?` });
  }
  for (const c of x.consequences) add({ group: "consequence", kind: "new", target_id: null, entity_type: "consequence", name: c.text.replace(/[.]$/, "").slice(0, 120), body: c.text, cite: citeText(c.cite, ps) });
  return out.filter((p) => p.body.trim() && (p.kind === "addition" || p.name));
}

/** The three-part recap (T-11.03.02), in the same shape as the hand-written template. */
export function recapMarkdown(r: Extract["recap"]): string {
  return [`**Where we were.** ${r.where.trim()}`, `**What happened.** ${r.happened.trim()}`, `**Where we are now.** ${r.now.trim()}`].join("\n\n");
}
