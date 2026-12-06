// Finds fantasy icons by name for the homebrew picture library. Icon names are hyphenated
// words ("ogre", "mimic-chest", "health-potion"); D&D words the set doesn't use map to the
// closest icons below.

/** D&D words the icon names don't use, and the icon words to look for instead. */
export const ALSO: Record<string, string[]> = {
  beholder: ["beast-eye", "all-seeing-eye", "eyeball"],
  lich: ["crowned-skull", "skull-staff", "death-skull"],
  kobold: ["lizardman", "dragon-head"],
  owlbear: ["owl", "bear-head"],
  ogre: ["troll", "giant", "brute", "oni", "orc-head", "spiked-bat"],
  troll: ["ogre", "giant", "brute"],
  giant: ["ogre", "troll", "brute"],
  gelatinous: ["transparent-slime", "slime"],
  ooze: ["slime", "transparent-slime"],
  wraith: ["floating-ghost", "ghost"],
  specter: ["floating-ghost", "ghost"],
  demon: ["imp", "horned-helm", "devil-mask"],
  fiend: ["imp", "devil-mask"],
  elemental: ["fire", "ice-golem", "rock-golem", "tornado"],
  mage: ["wizard-face", "wizard-staff", "pointy-hat"],
  wizard: ["wizard-face", "wizard-staff"],
  sorcerer: ["wizard-face", "magic-swirl"],
  necromancer: ["skull-staff", "death-skull"],
  cleric: ["sun-priest", "holy-symbol"],
  priest: ["sun-priest"],
  paladin: ["black-knight-helm", "mounted-knight"],
  ranger: ["bow-arrow", "hood"],
  druid: ["oak-leaf", "wolf-head"],
  bard: ["lyre"],
  dragon: ["dragon-head", "dragon-breath", "wyvern"],
  gnoll: ["wolf-head", "hyena-head"],
  hobgoblin: ["goblin-head", "orc-head"],
  bugbear: ["goblin-head", "bear-head"],
  mind: ["brain-tentacle"],
  flayer: ["brain-tentacle"],
  basilisk: ["lizard-tongue", "snake"],
  halfling: ["hood"],
  amulet: ["gem-pendant", "necklace"],
  longsword: ["broadsword", "pointy-sword"],
  shortsword: ["stiletto", "pointy-sword"],
  greatsword: ["broadsword"],
  rapier: ["stiletto"],
  scimitar: ["curvy-knife"],
  greataxe: ["battle-axe"],
  handaxe: ["hatchet", "battle-axe"],
  warhammer: ["flat-hammer", "war-pick"],
  longbow: ["bow-arrow"],
  shortbow: ["bow-arrow"],
  plate: ["breastplate"],
  chain: ["chain-mail"],
  leather: ["leather-armor"],
  healing: ["health-potion"],
};

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter((w) => w.length >= 2 && !STOP.has(w));

const STOP = new Set(["of", "the", "and", "an", "to", "in", "on", "for"]);

const singular = (w: string) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

/** Icon names for a search, best first. A whole-word hit beats a prefix hit; an exact name beats both. */
export function findIcons(names: readonly string[], q: string, limit = 24): string[] {
  const qw = words(q).map(singular);
  if (qw.length === 0) return [];
  const slug = qw.join("-");
  const extra = qw.flatMap((w) => ALSO[w] ?? []);
  const scored: [string, number][] = [];
  for (const name of names) {
    const parts = name.split("-").map(singular);
    let score = 0;
    if (name === slug || singular(name) === slug) score += 100;
    const ex = extra.indexOf(name);
    if (ex >= 0) score += 60 - ex;
    for (const w of qw) {
      if (parts.includes(w)) score += 20;
      else if (w.length >= 4 && parts.some((p) => p.startsWith(w))) score += 8;
    }
    if (score > 0) scored.push([name, score - parts.length * 0.1]);
  }
  return scored.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([n]) => n);
}

export const titleOf = (name: string) => name.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** A painted portrait in the bundled art set (public/art/portraits). */
export type ArtEntry = { id: string; title: string; tags: readonly string[] };

/** Portraits for a search, best first: a word in the title beats a search word, and more matched words rank higher. */
export function findArt(entries: readonly ArtEntry[], q: string, limit = 12): ArtEntry[] {
  const qw = words(q).map(singular);
  if (qw.length === 0) return [];
  const phrase = qw.join(" ");
  const scored: [ArtEntry, number][] = [];
  for (const e of entries) {
    const tw = words(e.title).map(singular);
    const tags = e.tags.map(singular);
    let score = 0;
    let hits = 0;
    if (tw.join(" ") === phrase) score += 100;
    for (const w of qw) {
      const add = tw.includes(w) ? 30 : tags.includes(w) ? 15 : w.length >= 4 && [...tw, ...tags].some((p) => p.startsWith(w)) ? 6 : 0;
      score += add;
      if (add > 0) hits++;
    }
    if (hits > 0) scored.push([e, score + hits * 10 - tw.length * 0.5]);
  }
  return scored.sort((a, b) => b[1] - a[1] || a[0].title.localeCompare(b[0].title) || a[0].id.localeCompare(b[0].id)).slice(0, limit).map(([e]) => e);
}
