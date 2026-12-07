// Inbox kind guess (Stage 9, flows workshop Q25): a free, offline guess at what an idea is,
// so one tap can file it. Pure word matching; it never files anything by itself.

export type GuessKind = "npc" | "location" | "faction" | "item" | "creature" | "hook";

/** Where a guess files to: a lore type, or a block with the Hook job. */
export const KIND_LABEL: Record<GuessKind, string> = {
  npc: "NPC",
  location: "Place",
  faction: "Faction",
  item: "Item",
  creature: "Monster",
  hook: "Hook",
};

type Rule = { kind: GuessKind; words: RegExp; weight?: number };

// Word lists stay short and common. Each hit adds its weight; the best score wins.
const RULES: Rule[] = [
  {
    kind: "npc",
    words:
      /\b(he|she|his|her|him|they're a|named|called|innkeeper|barkeep|merchant|captain|priest(ess)?|guard|smuggler|noble|lord|lady|king|queen|prince(ss)?|widow|blacksmith|sailor|thief|wizard|mage|witch|old man|old woman|girl|boy|daughter|son|mother|father|brother|sister|npc|wants|voice|accent|speaks)\b/gi,
  },
  {
    kind: "location",
    words:
      /\b(town|village|city|port|harbou?r|tavern|inn|temple|shrine|tower|keep|castle|ruins?|cave|cavern|forest|woods|swamp|marsh|bog|island|bridge|road|market|district|dungeon|crypt|tomb|mine|valley|mountain|lake|river|coast|place|located|lies (north|south|east|west))\b/gi,
  },
  {
    kind: "faction",
    words: /\b(guild|order|cult|church|house|clan|tribe|gang|syndicate|company|council|league|brotherhood|sisterhood|circle|society|faction|crew)\b/gi,
  },
  {
    kind: "item",
    words: /\b(sword|blade|dagger|ring|amulet|staff|wand|potion|scroll|cloak|armou?r|shield|bow|relic|artifact|artefact|item|magic item|key|map to|gem|crown|tome|book of)\b/gi,
  },
  {
    kind: "creature",
    words: /\b(monster|beast|creature|dragon|undead|ghoul|zombie|skeleton|wraith|ghost|troll|ogre|goblins?|kobolds?|orcs?|wolf|wolves|spider|hag|demon|devil|fiend|horror|swarm|stat ?block|cr \d+)\b/gi,
  },
  {
    kind: "hook",
    words:
      /\b(hook|quest|job|hires?|bounty|reward|rumou?r|missing|stolen|kidnapp(ed|ing)|rescue|escort|deliver|investigate|what if|secret(ly)?|twist|the party|the pcs|players|attack(s|ed)? the|ambush|heist|chase|mystery|asks? the)\b/gi,
    weight: 1.2,
  },
];

export type Guess = { kind: GuessKind; label: string; score: number };

/** Best guesses first, at most `max`. Empty when nothing matches. */
export function guessKinds(text: string, max = 2): Guess[] {
  const t = text.slice(0, 4000);
  const scores = new Map<GuessKind, number>();
  for (const r of RULES) {
    const hits = t.match(r.words)?.length ?? 0;
    if (hits) scores.set(r.kind, (scores.get(r.kind) ?? 0) + hits * (r.weight ?? 1));
  }
  // A capitalised two-word name ("Old Brena", "Captain Voss") leans NPC.
  if (/\b[A-Z][a-z]+ [A-Z][a-z]+\b/.test(t)) scores.set("npc", (scores.get("npc") ?? 0) + 0.5);
  return [...scores]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([kind, score]) => ({ kind, label: KIND_LABEL[kind], score }));
}

/** The single best guess, or null. */
export function guessKind(text: string): Guess | null {
  return guessKinds(text, 1)[0] ?? null;
}

/** "hook" files as a block with the Hook job; every other kind is a lore type. */
export const isLoreKind = (k: string): k is Exclude<GuessKind, "hook"> => k in KIND_LABEL && k !== "hook";

/** "an NPC", "a place", "an item": the guess as it reads in a sentence. */
export function kindPhrase(label: string): string {
  const word = label === "NPC" ? "NPC" : label.toLowerCase();
  return `${/^[aeiou]/i.test(word) || word === "NPC" ? "an" : "a"} ${word}`;
}
