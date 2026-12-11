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

export const IMPORTANCE = { 1: "Minor", 2: "Useful", 3: "Key" } as const;
export type Importance = keyof typeof IMPORTANCE;
/** How many clues a secret should have, by how much it matters (card #580): Key 3, Useful 2, Minor 1. */
export const CLUES_FOR: Record<Importance, number> = { 1: 1, 2: 2, 3: 3 };

export type SecretPick = { name: string; summary: string; importance: Importance; clues: { name: string; where: string }[] };

/**
 * One AI secret option (card #580), written as lines the DM can edit before adding:
 *   Key: Orrin sank the Gannet himself — It turns Wren's friend into the man who drowned her sister.
 *   Clue: The Gannet's logbook in Orrin's sea chest — The Gull & Anchor, upstairs
 * The level word (Key, Useful or Minor) is optional; `fallback` is used without it.
 */
export function parseSecret(o: string, fallback: Importance = 2): SecretPick {
  const lines = o.split(/\n+/).map((l) => l.trim().replace(/^[-*•]\s*/, "")).filter(Boolean);
  const clueLine = /^clue\s*\d*\s*[:.)-]\s*/i;
  const head = lines.find((l) => !clueLine.test(l)) ?? "";
  const lv = head.match(/^\(?(key|useful|minor)\)?\s*[:.—–-]\s*/i);
  const word = lv?.[1].toLowerCase();
  const importance: Importance = word === "key" ? 3 : word === "useful" ? 2 : word === "minor" ? 1 : fallback;
  const { name, summary } = parseConclusion(lv ? head.slice(lv[0].length) : head);
  const clues = lines
    .filter((l) => clueLine.test(l))
    .map((l) => {
      const s = l.replace(clueLine, "");
      const m = s.match(/^(.{1,200}?)\s*\|\s*(.+)$/) ?? s.match(/^(.{1,200}?)\s+[—–]\s+(.+)$/) ?? s.match(/^(.{1,200}?)\s+-\s+(.+)$/);
      return { name: (m ? m[1] : s).replace(/[.\s]+$/, "").slice(0, 200), where: (m ? m[2] : "").replace(/[.\s]+$/, "").slice(0, 300) };
    })
    .filter((c) => c.name)
    .slice(0, 5);
  return { name, summary, importance, clues };
}

export type Level = Importance | "mix";
export const LEVELS: { value: Level; label: string }[] = [
  { value: 3, label: "●●● Key" },
  { value: 2, label: "●● Useful" },
  { value: 1, label: "● Minor" },
  { value: "mix", label: "A mix" },
];
export const SECRET_WEIGHT: Record<Importance, string> = {
  3: "Key: it changes the whole campaign once known (who is really behind the main threat, a betrayal, what an artifact truly does). Ties straight into a hot thread and at least one player character.",
  2: "Useful: it changes what the party will choose to do next (a hidden alliance, a debt, where something is kept). Ties into an open thread or a faction.",
  1: "Minor: a nice find that adds flavor or a small edge (a habit, a hiding place, a grudge). Quick to plant in one scene.",
};

/** What the AI is asked to write for one option at a level (exported for tests). */
export function secretHint(level: Level): string {
  const shape = (n: Importance) =>
    `${IMPORTANCE[n]}: the secret as a short plain statement (under 14 words) — why it matters: what changes for the party once they know, in one sentence.` +
    "\n" +
    Array.from({ length: CLUES_FOR[n] }, () => "Clue: what the players find — where or from whom").join("\n");
  const levels: Importance[] = level === "mix" ? [3, 2, 1] : [level];
  // Codex on #587: the hint must stay under suggestFields' 1,500-character limit, so the clue example is said once.
  return [
    "One secret the players don't know yet and the clues that point to it, written as lines:",
    ...levels.map(shape),
    "(Keep the — between what they find and where: e.g. 'Clue: A sea-green cloak with a torn hem — Fenmoor Manor, Edric's wardrobe'.)",
    level === "mix" ? "Make the three options one Key, one Useful and one Minor secret, each with its number of clue lines." : `How much it matters: ${SECRET_WEIGHT[level]}`,
    "Build it from the campaign's threads, villains, factions and player characters' arcs and backstories, using names already in the campaign. Make it surprising but fair: it should explain something the players have already seen. Each clue is reachable a different way (a place, a person, something the villain does) and names a place or person already in the campaign. Make the three options different kinds of secret. Never repeat or contradict a secret already listed.",
  ].join("\n");
}

