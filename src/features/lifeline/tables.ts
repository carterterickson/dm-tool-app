// Off-script lifeline tables (F-05.06, F-12.05). Original content, free to use.
// Each generator returns something Carter can read aloud in seconds and save as canon.

import type { Rng } from "@/lib/dice";

const pick = <T,>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length)];

const FIRST = [
  "Adra", "Bram", "Cael", "Dessa", "Edrik", "Fenna", "Garrow", "Hesk", "Ilsa", "Jory", "Kestrel", "Lio",
  "Marn", "Nell", "Orrin", "Pell", "Quill", "Rhosyn", "Sef", "Tamsin", "Ulric", "Vey", "Wren", "Yara",
  "Zoltan", "Brisa", "Coll", "Dunya", "Ebb", "Faro", "Gisela", "Hob", "Isolde", "Jaspar", "Kit", "Lusk",
];
const LAST = [
  "Ashdown", "Brightwater", "Coalby", "Dunmere", "Fallow", "Greaves", "Hollin", "Ironside", "Kettle",
  "Larkspur", "Mossfoot", "Nettle", "Oakhart", "Pike", "Quarry", "Rook", "Saltmarsh", "Thorne", "Underhill",
  "Vane", "Whitlock", "Yarrow",
];
export const ROLES = [
  "dockhand", "tax collector", "street preacher", "retired soldier", "fence", "midwife", "courier", "innkeeper",
  "apprentice wizard", "rat catcher", "noble's steward", "gravedigger", "caravan guard", "herbalist",
  "minstrel", "smuggler", "town crier", "blacksmith", "pilgrim", "bounty hunter", "cartographer", "beggar who sees everything",
];
export const WANTS = [
  "to pay off a debt by sundown", "revenge on a former partner", "to get out of town quietly", "proof their sibling is alive",
  "a buyer for something stolen", "to be taken seriously", "a cure for a sick child", "to keep a secret buried",
  "the party's help, but won't say why", "to sell the party a map", "the reward on a missing person", "to impress their guild",
  "a protector for one night", "to find who's been following them",
];
export const QUIRKS = [
  "never makes eye contact", "laughs at the wrong moments", "chews a clove stick", "speaks in questions", "keeps a pet beetle",
  "counts coins while talking", "has a fresh bandage on one hand", "quotes scripture badly", "overly formal", "whispers everything",
  "hums the same three notes", "wears too much perfume", "is missing two fingers", "stands too close",
];
export const VOICES = [
  "slow and gravelly", "fast, clipped, nervous", "sing-song", "booming and warm", "dry and sarcastic", "breathy whisper",
  "thick regional accent", "precise, like a clerk", "cheerful and loud", "tired and flat",
];

const PLACE_KINDS = ["tavern", "shop", "temple", "house", "warehouse", "shrine", "bathhouse", "stable", "library", "market stall"];
export const TAVERN_A = ["Gilded", "Drowned", "Crooked", "Sleeping", "Rusty", "Laughing", "Black", "Wandering", "Salted", "Broken"];
export const TAVERN_B = ["Goose", "Lantern", "Anchor", "Stag", "Kettle", "Crown", "Eel", "Wheel", "Moth", "Barrel"];
export const SIGHTS = [
  "smoke-stained rafters hung with dried fish", "a cracked stained-glass window throwing red light", "sawdust floor tracked with mud",
  "a caged songbird that never stops singing", "a wall of mismatched clocks", "candles in skulls", "a mural half painted over",
  "a fireplace big enough to stand in", "shelves of jars with things floating in them", "a trapdoor someone tried to hide under a rug",
];
const SOUNDS = [
  "a fiddle playing slightly out of tune", "dripping water somewhere unseen", "a heated argument in the back", "bells from a nearby tower",
  "a dog growling under a table", "glass breaking every few minutes", "a low chant", "wind whistling through a broken shutter",
];
export const SMELLS = [
  "burnt sugar", "wet wool", "incense and old sweat", "fresh bread", "tar and salt", "lamp oil", "rot under perfume", "pipe smoke and cloves",
];

export const COMPLICATIONS = [
  "The bridge is out, or about to be.",
  "A rival adventuring party arrives with the same goal.",
  "The city watch shows up asking about the party by name.",
  "Someone the party helped earlier is in trouble nearby.",
  "A storm hits; everyone needs shelter now.",
  "The contact is dead when they arrive.",
  "A thief lifts something small but important from a PC.",
  "The NPC they need is drunk, sick or terrified.",
  "A fire breaks out two streets over.",
  "A child attaches themselves to the party and won't leave.",
  "The price just doubled. Someone else made an offer.",
  "A messenger arrives with news from a PC's past.",
  "The floor gives way.",
  "An old enemy is in the same room, and hasn't noticed them yet.",
  "A local festival blocks every road.",
  "Their mounts or gear go missing.",
];

const RUMORS = [
  "Lights have been seen in the old {place} after dark.",
  "{npc} owes money to the wrong people.",
  "Someone is paying silver for any news of strangers asking questions.",
  "The well water tastes of iron since the last full moon.",
  "A noble's heir vanished on the road last week. No ransom note.",
  "The {place} is built over something older.",
  "{npc} was seen burying something at midnight.",
  "Wolves won't go near the north road anymore. Nobody knows why.",
  "The temple's offering box was full yesterday and empty today.",
  "A ship came in with no crew and its cargo hold sealed.",
];

const ENCOUNTERS: { minLevel: number; text: string; monsters: string[] }[] = [
  { minLevel: 1, text: "Bandits demand a toll at a narrow pass.", monsters: ["Bandit", "Bandit", "Bandit", "Bandit Captain"] },
  { minLevel: 1, text: "Wolves circle the camp at night.", monsters: ["Wolf", "Wolf", "Wolf"] },
  { minLevel: 1, text: "Goblins have rigged a trap and wait in the trees.", monsters: ["Goblin Warrior", "Goblin Warrior", "Goblin Warrior", "Goblin Boss"] },
  { minLevel: 1, text: "Giant rats pour out of a collapsed cellar.", monsters: ["Giant Rat", "Giant Rat", "Giant Rat", "Giant Rat", "Giant Rat"] },
  { minLevel: 2, text: "A pack of ghouls feeding in a graveyard.", monsters: ["Ghoul", "Ghoul", "Ghoul"] },
  { minLevel: 3, text: "An owlbear defends its nest.", monsters: ["Owlbear"] },
  { minLevel: 3, text: "Cultists mid-ritual with a guardian.", monsters: ["Cultist", "Cultist", "Cultist", "Cultist Fanatic"] },
  { minLevel: 4, text: "An ogre and its goblin hangers-on.", monsters: ["Ogre", "Goblin Warrior", "Goblin Warrior"] },
  { minLevel: 5, text: "Trolls under the old bridge.", monsters: ["Troll"] },
  { minLevel: 5, text: "A wyvern swoops on the party in open ground.", monsters: ["Wyvern"] },
  { minLevel: 7, text: "A young dragon claims the road as its territory.", monsters: ["Young Green Dragon"] },
];

export type QuickNpc = { name: string; role: string; want: string; quirk: string; voice: string };
export function quickNpc(rng: Rng): QuickNpc {
  return {
    name: `${pick(FIRST, rng)} ${pick(LAST, rng)}`,
    role: pick(ROLES, rng),
    want: pick(WANTS, rng),
    quirk: pick(QUIRKS, rng),
    voice: pick(VOICES, rng),
  };
}

export type QuickPlace = { name: string; kind: string; aspects: string[]; occupant: QuickNpc };
export function quickPlace(rng: Rng): QuickPlace {
  const kind = pick(PLACE_KINDS, rng);
  const occupant = quickNpc(rng);
  const name = kind === "tavern" ? `The ${pick(TAVERN_A, rng)} ${pick(TAVERN_B, rng)}` : `${occupant.name.split(" ")[1]}'s ${kind}`;
  return { name, kind, aspects: [pick(SIGHTS, rng), pick(SOUNDS, rng), `smells of ${pick(SMELLS, rng)}`], occupant };
}

export function quickComplication(rng: Rng) {
  return pick(COMPLICATIONS, rng);
}

export function quickRumor(rng: Rng, world: { npcs: string[]; places: string[] }) {
  const t = pick(RUMORS, rng);
  return t
    .replace("{npc}", world.npcs.length ? pick(world.npcs, rng) : `${pick(FIRST, rng)} the ${pick(ROLES, rng)}`)
    .replace("{place}", world.places.length ? pick(world.places, rng) : `${pick(PLACE_KINDS, rng)}`);
}

export function quickEncounter(rng: Rng, partyLevel: number) {
  const fits = ENCOUNTERS.filter((e) => e.minLevel <= Math.max(1, partyLevel) && e.minLevel >= Math.max(1, partyLevel - 4));
  return pick(fits.length ? fits : ENCOUNTERS, rng);
}

/** Every monster name the encounter table uses (tested against the SRD list). */
export const ENCOUNTER_MONSTERS = [...new Set(ENCOUNTERS.flatMap((e) => e.monsters))];
