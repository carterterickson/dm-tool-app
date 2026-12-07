// Worldbuild buddy and World rules (switch plan Stage 6). Pure, so it is unit-tested.
// The buddy's start screen shows gaps first, then "pick a type", then free writing. Every
// new idea goes through a canon check (near-duplicates, world-rule breaks, links) before saving.

import { guessKinds, mentionedEntries } from "@/features/create/catalog";
import { findDuplicates, type DupEntry } from "@/features/lore/duplicates";
import { LORE_TYPES, typeDef } from "@/features/lore/registry";
import { isThin, orphans, type HealthRow, type Link } from "./health";

/** The seven things every world needs a rule about (flows workshop Q20). */
export const RULE_TOPICS = [
  { key: "magic", label: "Magic", ask: "Who can use magic, where it comes from, what it costs and what's forbidden", words: ["magic", "magical", "spell", "spells", "wizard", "wizards", "sorcerer", "sorcery", "arcane", "ritual", "rituals", "enchant", "enchanted", "mage", "mages", "witch", "warlock", "tidecraft"] },
  { key: "gods", label: "Gods", ask: "Whether gods are real, how they act in the world and what they want", words: ["god", "gods", "goddess", "deity", "deities", "divine", "pray", "prayer", "priest", "priests", "temple", "faith", "miracle", "miracles", "holy", "blessing", "curse"] },
  { key: "tech", label: "Technology", ask: "What people can build: weapons, ships, printing, medicine", words: ["gunpowder", "gun", "guns", "clockwork", "steam", "printing", "press", "forge", "steel", "iron", "machine", "machines", "crossbow", "crossbows", "cannon", "lantern", "lanterns"] },
  { key: "death", label: "Death", ask: "What happens when someone dies, and whether the dead can come back", words: ["death", "dead", "die", "dies", "dying", "resurrect", "resurrection", "revive", "raise", "raised", "undead", "ghost", "ghosts", "soul", "souls", "afterlife", "drowned", "corpse", "grave", "graves"] },
  { key: "travel", label: "Travel", ask: "How fast and how safely people get around, and what's out of reach", words: ["travel", "travels", "road", "roads", "miles", "ship", "ships", "sail", "sails", "voyage", "portal", "portals", "teleport", "teleportation", "horse", "caravan", "journey", "fly", "flying"] },
  { key: "calendar", label: "Time and calendar", ask: "How days, months, moons and holidays work", words: ["month", "months", "year", "years", "moon", "moons", "season", "seasons", "holiday", "holidays", "calendar", "festival", "night", "eclipse", "tide", "tides"] },
  { key: "tone", label: "Tone", ask: "How the world feels: grim or hopeful, what never shows up at your table", words: ["tone", "grim", "hopeful", "dark", "horror", "comedy", "gritty", "heroic", "bleak", "lines", "veils"] },
] as const;
export type RuleTopic = (typeof RULE_TOPICS)[number]["key"];
export const RULE_TOPIC_KEYS = RULE_TOPICS.map((t) => t.key) as RuleTopic[];
export const RULE_TYPE = "world_rule";

export function ruleTopic(key: string | undefined) {
  return RULE_TOPICS.find((t) => t.key === key);
}

const tokens = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\s'-]/gu, " ").split(/\s+/).filter(Boolean);

/** The topic a sentence most likely sets a rule about, or undefined. */
export function guessTopic(text: string): RuleTopic | undefined {
  const words = tokens(text);
  let best: { key: RuleTopic; n: number } | undefined;
  for (const t of RULE_TOPICS) {
    const n = words.filter((w) => (t.words as readonly string[]).includes(w)).length;
    if (n && (!best || n > best.n)) best = { key: t.key, n };
  }
  return best?.key;
}

/** Words that make a sentence sound like a law of the world rather than one event. */
const ABSOLUTE = /\b(always|never|every|everyone|no one|nobody|cannot|can't|can only|only (?:those|people|a|the)|must|forbidden|impossible|all (?:magic|gods|the dead|spells|souls)|none of|any(?:one)? who)\b/i;

export type RuleHint = { text: string; topic: RuleTopic };

/**
 * "Make this a world rule?": sentences in new lore that state a world-wide law, with a guessed
 * topic. Free (no AI), so it works with AI off. At most three.
 */
export function ruleHints(text: string, max = 3): RuleHint[] {
  const plain = text.replace(/@\[([^\]\n]{1,200})\]\([^)\n]{1,80}\)/g, "$1");
  const sentences = plain.split(/(?<=[.!?])\s+|\n+/).map((s) => s.replace(/^[-*•\s]+/, "").trim()).filter((s) => s.length >= 12 && s.length <= 300);
  const out: RuleHint[] = [];
  for (const s of sentences) {
    if (!ABSOLUTE.test(s)) continue;
    const topic = guessTopic(s);
    if (topic && !out.some((o) => o.text === s)) out.push({ text: s, topic });
    if (out.length >= max) break;
  }
  return out;
}

export type IndexRow = { id: string; name: string; type: string; aliases?: string[]; summary?: string };
export type RuleRow = { id: string; name: string; summary: string; status: string; fields: Record<string, string> };
export type Draft = { type: string; name: string; summary: string; details?: string; secret?: string };

export type CanonDup = { id: string; name: string; type: string; why: string; score: number };

/** Near-duplicates of a new idea among the world's entries (same rules as Lore → Possible duplicates). */
export function duplicatesOf(draft: Pick<Draft, "name" | "type">, index: IndexRow[], threshold = 0.84): CanonDup[] {
  const me: DupEntry = { id: "__draft__", name: draft.name.trim(), type: draft.type, aliases: [] };
  if (!me.name) return [];
  const pool: DupEntry[] = index.map((e) => ({ id: e.id, name: e.name, type: e.type, aliases: e.aliases ?? [] }));
  return findDuplicates([me, ...pool], threshold)
    .filter((p) => p.a.id === me.id || p.b.id === me.id)
    .map((p) => {
      const other = p.a.id === me.id ? p.b : p.a;
      return { id: other.id, name: other.name, type: other.type, why: p.why, score: p.score };
    })
    .slice(0, 5);
}

/** Entries the idea names in its text, to offer as links. Duplicates are left out. */
export function linkSuggestions(draft: Draft, index: IndexRow[], skip: Set<string> = new Set(), max = 6): IndexRow[] {
  const text = [draft.summary, draft.details ?? "", draft.secret ?? ""].join(" ");
  return mentionedEntries(text, index.filter((e) => !skip.has(e.id) && e.type !== RULE_TYPE && e.type !== "inbox"), max);
}

/** Confirmed rules whose topic the idea touches, for an eye check when AI is off. */
export function rulesTouched(draft: Draft, rules: RuleRow[]): RuleRow[] {
  const text = [draft.name, draft.summary, draft.details ?? "", draft.secret ?? ""].join(" ");
  const words = new Set(tokens(text));
  const topics = new Set(RULE_TOPICS.filter((t) => (t.words as readonly string[]).some((w) => words.has(w))).map((t) => t.key as string));
  return rules.filter((r) => r.status === "confirmed" && topics.has(r.fields.topic ?? ""));
}

export type CanonReport = { dups: CanonDup[]; links: IndexRow[]; rules: RuleRow[]; hints: RuleHint[] };

/** The free half of the canon check. The AI half adds rule breaks on top. */
export function canonCheck(draft: Draft, index: IndexRow[], rules: RuleRow[]): CanonReport {
  const dups = duplicatesOf(draft, index);
  const text = [draft.summary, draft.details ?? "", draft.secret ?? ""].join("\n");
  return { dups, links: linkSuggestions(draft, index, new Set(dups.map((d) => d.id))), rules: rulesTouched(draft, rules), hints: ruleHints(text) };
}

/** Types the buddy can make: world lore, never inbox ideas or blocks (blocks have their own flow). */
export const BUDDY_TYPES = LORE_TYPES.filter((t) => t.key !== RULE_TYPE && t.key !== "contradiction");
const BUDDY_KEYS = new Set(BUDDY_TYPES.map((t) => t.key));

/** The best lore type for a piece of free writing. */
export function guessType(text: string): string {
  return guessKinds(text, 6).find((k) => BUDDY_KEYS.has(k.key))?.key ?? "lore";
}

/** A name from the first words of a paragraph: "Name:", "Name -", a capitalized run, or the first few words. */
export function guessName(text: string): string {
  const first = text.trim().split("\n")[0].replace(/^[#*\-•\s]+/, "");
  const labelled = first.match(/^([^:–—-]{2,60})\s*[:–—-]\s+/);
  if (labelled) return labelled[1].trim();
  const caps = first.match(/\b((?:[A-Z][\p{L}'’]+)(?:\s+(?:of|the|de|van|von|du)?\s*[A-Z][\p{L}'’]+){0,3})/u);
  if (caps && !/^(The|A|An|In|On|At|When|If|There|This|That|It|She|He|They)$/.test(caps[1])) return caps[1].trim();
  return first.split(/\s+/).slice(0, 4).join(" ").replace(/[.,;:!?]+$/, "");
}

/**
 * Free writing sorted into entries without AI: one entry per paragraph (blank line), its type
 * guessed from keywords and its name from the first words. The AI version does better; this
 * keeps the buddy working with AI off.
 */
export function roughSort(text: string, max = 12): Draft[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 3)
    .slice(0, max)
    .map((p) => {
      const name = guessName(p).slice(0, 120);
      const rest = p.replace(/^[#*\-•\s]+/, "");
      const body = rest.startsWith(name) ? rest.slice(name.length).replace(/^\s*[:–—-]\s*/, "") : rest;
      const sentences = body.split(/(?<=[.!?])\s+/);
      return { type: guessType(p), name, summary: (sentences[0] ?? "").slice(0, 300), details: sentences.slice(1).join(" ").slice(0, 4000) };
    });
}

// ── What's missing? ──────────────────────────────────────────────────────────────────────

export type Gap = {
  key: string;
  title: string;
  why: string;
  /** Where the gap's button goes: the buddy with a type and prompt, or another page. */
  action: { label: string; type?: string; prompt?: string; about?: string; href?: string };
  weight: number;
};

/** Types most worlds want at least one of, with the question that starts one. */
const CORE: { type: string; prompt: string; weight: number }[] = [
  { type: "faction", prompt: "A group with a goal that would change the world if they got it", weight: 70 },
  { type: "npc", prompt: "Someone the party will want to talk to", weight: 68 },
  { type: "location", prompt: "A place worth travelling to", weight: 66 },
  { type: "deity", prompt: "A god people pray to when things go wrong", weight: 50 },
  { type: "culture", prompt: "A people with one custom the party could trip over", weight: 48 },
  { type: "creature", prompt: "A creature that belongs to this world and no other", weight: 40 },
  { type: "item", prompt: "An object people would kill for", weight: 36 },
];

export type GapInput = {
  rows: (HealthRow & { status?: string })[];
  links: Link[];
  upcoming: Set<string>;
  rules: RuleRow[];
  /** Pairs on Possible duplicates. */
  dupCount: number;
  /** Ideas waiting in the Inbox. */
  inboxCount: number;
  base: string;
  worldBase: string;
};

/** "What's missing?": the most useful things to fill in next, best first. */
export function worldGaps(g: GapInput): Gap[] {
  const out: Gap[] = [];
  const count = (t: string) => g.rows.filter((r) => r.type === t).length;

  // Thin entries the party meets next session come first: they matter this week.
  for (const r of g.rows.filter((r) => g.upcoming.has(r.id) && isThin(r)).slice(0, 3)) {
    out.push({
      key: `thin-${r.id}`,
      title: `${r.name} is thin, and the party meets them next session`,
      why: `Only ${r.summary ? "a summary" : "a name"} so far.`,
      action: { label: "Flesh it out", type: r.type, about: r.id, prompt: `More about ${r.name}: what they want, a secret, and one detail the players will remember` },
      weight: 100,
    });
  }

  const confirmed = new Set(g.rules.filter((r) => r.status === "confirmed").map((r) => r.fields.topic));
  const drafts = g.rules.filter((r) => r.status === "draft").length;
  if (drafts) out.push({ key: "rule-drafts", title: `${drafts} world rule ${drafts === 1 ? "draft waits" : "drafts wait"} for your OK`, why: "Drafted from your lore. Confirm, edit or drop each.", action: { label: "Review rules", href: `${g.base}/rules` }, weight: 90 });
  const missing = RULE_TOPICS.filter((t) => !confirmed.has(t.key));
  if (missing.length) {
    out.push({
      key: "rules",
      title: missing.length === RULE_TOPICS.length ? "No world rules yet" : `No rule yet for ${listJoin(missing.map((t) => t.label.toLowerCase()))}`,
      why: "Rules keep rulings and new lore consistent. The buddy checks new ideas against them.",
      action: { label: "Set world rules", href: `${g.base}/rules` },
      weight: 80 - (RULE_TOPICS.length - missing.length) * 3,
    });
  }

  for (const c of CORE) {
    if (count(c.type) === 0) {
      const def = typeDef(c.type);
      out.push({ key: `none-${c.type}`, title: `No ${def.plural.toLowerCase()} yet`, why: c.prompt + ".", action: { label: `Brainstorm ${articleFor(def.label)} ${def.label.toLowerCase()}`, type: c.type, prompt: c.prompt }, weight: c.weight });
    }
  }

  if (g.dupCount) out.push({ key: "dups", title: `${g.dupCount} possible ${g.dupCount === 1 ? "duplicate" : "duplicates"}`, why: "Two entries that may be the same thing. Merge or mark them different.", action: { label: "Check them", href: `${g.worldBase}/lore/duplicates` }, weight: 60 });
  if (g.inboxCount) out.push({ key: "inbox", title: `${g.inboxCount} ${g.inboxCount === 1 ? "idea" : "ideas"} in your Inbox`, why: "Quick notes waiting to become real entries.", action: { label: "Open Inbox", href: `${g.worldBase}/inbox` }, weight: 55 });

  const lonely = orphans(g.rows, g.links).filter((r) => r.type !== RULE_TYPE && r.type !== "inbox" && r.type !== "block");
  if (lonely.length) {
    const r = lonely[0];
    out.push({
      key: "orphans",
      title: lonely.length === 1 ? `${r.name} isn't linked to anything` : `${lonely.length} entries aren't linked to anything`,
      why: `Tie ${lonely.length === 1 ? "it" : `${r.name} and the rest`} to people and places so it comes up in play.`,
      action: { label: "Find ties", type: r.type, about: r.id, prompt: `Ways ${r.name} ties into people, places and factions already in the world` },
      weight: 45,
    });
  }

  const thinOther = g.rows.filter((r) => !g.upcoming.has(r.id) && isThin(r) && !["inbox", "block", RULE_TYPE].includes(r.type));
  if (thinOther.length >= 3) out.push({ key: "thin", title: `${thinOther.length} entries are only a name or a line`, why: "World health lists them all with questions that make each one playable.", action: { label: "Open World health", href: `${g.base}/health` }, weight: 30 });

  return out.sort((a, b) => b.weight - a.weight);
}

function listJoin(xs: string[]) {
  return xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}
function articleFor(label: string) {
  return /^[AEIOU]|^NPC/i.test(label) ? "an" : "a";
}

/** The buddy's link with a type and prompt filled in. */
export function buddyHref(base: string, a: { type?: string; prompt?: string; about?: string }) {
  const q = new URLSearchParams();
  if (a.type) q.set("type", a.type);
  if (a.prompt) q.set("prompt", a.prompt);
  if (a.about) q.set("about", a.about);
  const s = q.toString();
  return `${base}/idea${s ? `?${s}` : ""}`;
}
