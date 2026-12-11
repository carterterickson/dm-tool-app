// Which request fields the wiki can fill (Carter's note #516): free-text fields only, so the
// AI never picks a chip, a size or a detail level for the DM. Pure, so it is unit-tested.
import { DETAIL_CARDS, KIND_CARDS, QUICK_CARDS, type Answers, type Field, type ModelKind } from "./catalog";

/** Detail cards with nothing the wiki could say (pictures, links, colour swatches, detail level). */
const SKIP = new Set(["ref_pics", "refs", "colors", "level"]);

export function wikiFillFields(kind: ModelKind): Field[] {
  const must = QUICK_CARDS.flatMap((c) => c.fields).filter((f) => f.key === "must");
  return [...KIND_CARDS[kind].fields, ...DETAIL_CARDS.flatMap((c) => c.fields), ...must].filter((f) => (f.kind === "text" || f.kind === "long") && !SKIP.has(f.key));
}

/** Adds the wiki's answers to empty fields only: anything the DM typed stays as it is. */
export function mergeWikiFill(a: Answers, fill: Answers): { answers: Answers; filled: string[] } {
  const out = { ...a };
  const filled: string[] = [];
  for (const [k, v] of Object.entries(fill)) {
    if (!v.trim() || (out[k] ?? "").trim()) continue;
    out[k] = v.trim();
    filled.push(k);
  }
  return { answers: out, filled };
}

// Review #528/#529: what each bit of wiki text is about, so a character's request only takes
// details about the character. A place that mentions Sister Ilse ("Oil-black walls", "Wind that
// screams through the stair") describes the place, not her. The tags stay behind the scenes.

/** What a piece of wiki text is: the entry itself, a place, another person or thing, or story. */
export type InfoTag = "subject" | "setting" | "other" | "story";

const PLACE_TYPES = new Set(["location", "site", "room", "plane", "shop", "region", "building", "dungeon", "map"]);
export const tagFor = (passageKind: "entity" | "session" | "event" | string, entityType?: string): InfoTag =>
  passageKind !== "entity" ? "story" : entityType && PLACE_TYPES.has(entityType) ? "setting" : "other";

/** Kinds whose request is about one body or object, not a place. */
export const ABOUT_A_BODY = new Set<ModelKind>(["character", "creature", "artifact"]);

/** The words that name an entry: its whole name, and parts of it that aren't titles. */
export function nameWords(name: string): string[] {
  const TITLES = new Set(["sister", "brother", "father", "mother", "lord", "lady", "captain", "master", "mistress", "king", "queen", "prince", "princess", "old", "the", "sir", "dame"]);
  const n = name.toLowerCase();
  return [n, ...n.split(/[^a-z']+/).filter((w) => w.length > 3 && !TITLES.has(w))];
}

/** Only the lines and sentences of another entry that name the subject (by a name word or its id). */
export function mentionLines(text: string, words: string[], id: string): string[] {
  return text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((l) => l.trim())
    .filter((l) => l && (l.includes(id) || words.some((w) => l.toLowerCase().includes(w))));
}

/** A place's text without its lines that name the subject: what the place itself looks like. */
export function placeOnly(text: string, words: string[], id: string): string {
  const about = new Set(mentionLines(text, words, id));
  return text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((l) => l.trim())
    .filter((l) => l && !about.has(l))
    .join("\n");
}

const STOP = new Set(["the", "a", "an", "of", "and", "or", "to", "in", "on", "at", "with", "for", "is", "it", "its", "when", "that", "this", "through", "from", "by", "her", "his", "their"]);
const contentWords = (s: string) => s.toLowerCase().replace(/[^a-z0-9' -]+/g, " ").split(/[\s-]+/).filter((w) => w.length > 2 && !STOP.has(w));

/**
 * Drops answer lines lifted from places rather than said about the subject: most of the line's
 * words are in a setting's text and few are in the subject's own entry. Fields keep their other lines.
 */
export function dropBorrowed(answers: Answers, subjectText: string, settingText: string): Answers {
  if (!settingText.trim()) return answers;
  const own = new Set(contentWords(subjectText));
  const place = new Set(contentWords(settingText));
  // A line copied word for word from the place's own text is the place's, even when the entry's
  // text shares a word or two with it (Ilse's oily rag vs Lanternrock's "Oil-black walls", #552).
  const flat = (t: string) => ` ${contentWords(t).join(" ")} `;
  const placeFlat = flat(settingText);
  const ownFlat = flat(subjectText);
  const out: Answers = {};
  for (const [k, v] of Object.entries(answers)) {
    const kept = v.split("\n").filter((line) => {
      const w = contentWords(line);
      if (!w.length) return true;
      // ...unless the entry's own text says the same phrase (Codex on #582: "wears a red velvet cloak").
      if (w.length >= 2 && placeFlat.includes(flat(line)) && !ownFlat.includes(flat(line))) return false;
      const inPlace = w.filter((x) => place.has(x)).length / w.length;
      const inOwn = w.filter((x) => own.has(x)).length / w.length;
      return !(inPlace >= 0.6 && inOwn < 0.5);
    });
    if (kept.join("").trim()) out[k] = kept.join("\n");
  }
  return out;
}
