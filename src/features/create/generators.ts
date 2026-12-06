// Random generators for the add flow and the full form: names (with gender, ancestry and
// class), one-liners and quick picks. Original tables, free, no AI. Pure and seedable.

import type { Rng } from "@/lib/dice";
import * as L from "@/features/lifeline/tables";
import { buildModel, generate, type NameModel } from "@/features/worldbuilding/names";
import * as T from "./tables";

const pick = <T,>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length)];

const recentRows = new WeakMap<readonly unknown[], number[]>();

/**
 * A random row that hasn't come up lately: a row stays out until about 70% of its list has
 * been used, so ten rolls in a row don't repeat. Lists must be module-level constants.
 */
export function fresh<V>(list: readonly V[], rng: Rng): V {
  if (list.length < 4) return pick(list, rng);
  const recent = recentRows.get(list) ?? [];
  const open: number[] = [];
  for (let i = 0; i < list.length; i++) if (!recent.includes(i)) open.push(i);
  const i = open[Math.floor(rng() * open.length)];
  recentRows.set(list, [i, ...recent].slice(0, Math.floor(list.length * 0.7)));
  return list[i];
}

/** Two lists joined without repeats, lower case first letter kept as written. */
const join = <V,>(...lists: (readonly V[])[]): readonly V[] => [...new Set(lists.flat())];
const ROLES = join(L.ROLES, T.MORE_ROLES);
const WANTS = join(L.WANTS, T.MORE_WANTS);
const QUIRKS = join(L.QUIRKS, T.MORE_QUIRKS);
const VOICES = join(L.VOICES, T.MORE_VOICES);
const SIGHTS = join(L.SIGHTS, T.MORE_SIGHTS);
const SMELLS = join(L.SMELLS, T.MORE_SMELLS);
const TAVERN_A = join(L.TAVERN_A, T.MORE_TAVERN_A);
const TAVERN_B = join(L.TAVERN_B, T.MORE_TAVERN_B);
const COMPLICATIONS = L.COMPLICATIONS;
const { PLACE_A, PLACE_B, PLACE_C, FACTION_A, FACTION_B, ITEM_A, ITEM_B, DEITY_A, EVENT, AT, SECRETS, OWNERS, AIMS, POWERS } = T;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type Gender = "any" | "feminine" | "masculine" | "neutral";
export const GENDERS: { value: Gender; label: string }[] = [
  { value: "any", label: "Any" },
  { value: "feminine", label: "Feminine" },
  { value: "masculine", label: "Masculine" },
  { value: "neutral", label: "Neutral" },
];

type NameSet = { label: string; feminine: string[]; masculine: string[]; family: string[]; familyFirst?: boolean };

/** Sample names per ancestry. New names are grown from these, so they sound like they belong. */
export const ANCESTRIES: Record<string, NameSet> = {
  human: {
    label: "Human",
    feminine: ["Adela", "Brisa", "Corra", "Dessa", "Elin", "Fenna", "Gisela", "Hanne", "Ilsa", "Jorun", "Katrin", "Linnea", "Marta", "Nessa", "Odile", "Rosamund", "Signe", "Tamsin", "Wenna", "Yara"],
    masculine: ["Aldric", "Bram", "Cedric", "Doran", "Edrik", "Falk", "Garrow", "Hal", "Ivo", "Jory", "Kester", "Lusk", "Marek", "Niall", "Osric", "Pell", "Roderick", "Stellan", "Tobin", "Ulric"],
    family: ["Ashdown", "Brightwater", "Coalby", "Dunmere", "Fallow", "Greaves", "Hollin", "Ironside", "Kettle", "Larkspur", "Marlowe", "Nettle", "Oakhart", "Pike", "Ravensworth", "Saltmarsh", "Thorne", "Vane", "Whitlock", "Yarrow"],
  },
  elf: {
    label: "Elf",
    feminine: ["Aelwen", "Caelynn", "Elarin", "Faelith", "Ilyana", "Lirael", "Melisande", "Naivara", "Sariel", "Thessaly", "Valanthe", "Yllenna", "Shaelin", "Ithil", "Aerith"],
    masculine: ["Aelar", "Caladrel", "Erevan", "Faelar", "Galinndan", "Ivellan", "Lorien", "Mirandil", "Paelias", "Quarion", "Soveliss", "Thamior", "Varis", "Eldrin", "Halamar"],
    family: ["Amakiir", "Brightleaf", "Galanodel", "Holimion", "Liadon", "Moonwhisper", "Nailo", "Silverfrond", "Starfall", "Thornvale", "Windrivver", "Dawnbloom", "Ilphukiir", "Siannodel"],
  },
  dwarf: {
    label: "Dwarf",
    feminine: ["Amber", "Bardryn", "Dagnal", "Eldeth", "Gunnloda", "Helja", "Kathra", "Mardred", "Riswynn", "Torbera", "Vistra", "Hlin", "Ilde", "Sannl", "Audhild"],
    masculine: ["Adrik", "Baern", "Brottor", "Dain", "Eberk", "Gardain", "Harbek", "Kildrak", "Morgran", "Orsik", "Rurik", "Thoradin", "Ulfgar", "Vondal", "Tordek"],
    family: ["Balderk", "Battlehammer", "Brawnanvil", "Dankil", "Fireforge", "Frostbeard", "Gorunn", "Holderhek", "Ironfist", "Loderr", "Rumnaheim", "Stonehelm", "Torunn", "Ungart", "Deepdelver"],
  },
  halfling: {
    label: "Halfling",
    feminine: ["Andry", "Bree", "Callie", "Cora", "Euphemia", "Jillian", "Kithri", "Lavinia", "Lidda", "Merla", "Nedda", "Paela", "Portia", "Seraphina", "Verna"],
    masculine: ["Alton", "Ander", "Cade", "Corrin", "Eldon", "Errich", "Finnan", "Garret", "Lindal", "Lyle", "Merric", "Milo", "Osborn", "Perrin", "Roscoe"],
    family: ["Brushgather", "Goodbarrel", "Greenbottle", "Highhill", "Hilltopple", "Leagallow", "Tealeaf", "Thorngage", "Tosscobble", "Underbough", "Applebrook", "Puddlefoot"],
  },
  gnome: {
    label: "Gnome",
    feminine: ["Bimpnottin", "Breena", "Caramip", "Carlin", "Donella", "Duvamil", "Ella", "Ellyjobell", "Lilli", "Loopmottin", "Nissa", "Nyx", "Oda", "Orla", "Zanna"],
    masculine: ["Alston", "Alvyn", "Boddynock", "Brocc", "Burgell", "Dimble", "Eldon", "Erky", "Fonkin", "Frug", "Gerbo", "Gimble", "Jebeddo", "Orryn", "Zook"],
    family: ["Beren", "Daergel", "Folkor", "Garrick", "Nackle", "Murnig", "Ningel", "Raulnor", "Scheppen", "Timbers", "Turen", "Sprocketwhistle", "Fizzlebang"],
  },
  orc: {
    label: "Orc or half-orc",
    feminine: ["Baggi", "Emen", "Engong", "Kansif", "Myev", "Neega", "Ovak", "Ownka", "Shautha", "Sutha", "Vola", "Volen", "Yevelda", "Grisha", "Urza"],
    masculine: ["Dench", "Feng", "Gell", "Henk", "Holg", "Imsh", "Keth", "Krusk", "Mhurren", "Ront", "Shump", "Thokk", "Grukk", "Varg", "Ugrah"],
    family: ["Bonecleaver", "Skullsplitter", "Ironhide", "Ashmaw", "Bloodfang", "Stonetusk", "Grimjaw", "Redhand", "Blackmane", "Thunderfist"],
  },
  tiefling: {
    label: "Tiefling",
    feminine: ["Akta", "Anakis", "Bryseis", "Criella", "Damaia", "Ea", "Kallista", "Lerissa", "Makaria", "Nemeia", "Orianna", "Phelaia", "Rieta", "Vexia", "Zaleska"],
    masculine: ["Akmenos", "Amnon", "Barakas", "Damakos", "Ekemon", "Iados", "Kairon", "Leucis", "Melech", "Mordai", "Morthos", "Pelaios", "Skamos", "Therai", "Zevran"],
    family: ["Ashborne", "Cinderfell", "Duskmantle", "Embervale", "Grimward", "Hollowmere", "Nightbloom", "Sorrowind", "Vesperhall"],
  },
  dragonborn: {
    label: "Dragonborn",
    feminine: ["Akra", "Biri", "Daar", "Farideh", "Harann", "Havilar", "Jheri", "Kava", "Korinn", "Mishann", "Nala", "Perra", "Raiann", "Sora", "Surina"],
    masculine: ["Arjhan", "Balasar", "Bharash", "Donaar", "Ghesh", "Heskan", "Kriv", "Medrash", "Mehen", "Nadarr", "Pandjed", "Patrin", "Rhogar", "Shamash", "Torinn"],
    family: ["Clethtinthiallor", "Daardendrian", "Delmirev", "Drachedandion", "Fenkenkabradon", "Kepeshkmolik", "Kerrhylon", "Kimbatuul", "Linxakasendalor", "Myastan", "Nemmonis", "Norixius", "Ophinshtalajiir", "Turnuroth", "Yarjerit"],
    familyFirst: true,
  },
  goliath: {
    label: "Goliath",
    feminine: ["Gae-Al", "Kuori", "Manneo", "Nalla", "Orilo", "Paavu", "Pethani", "Thalai", "Uthal", "Vaunea"],
    masculine: ["Aukan", "Eglath", "Gauthak", "Ilikan", "Keothi", "Kuori", "Lo-Kag", "Maveith", "Thotham", "Vimak"],
    family: ["Anakalathai", "Elanithino", "Gathakanathi", "Kalagiano", "Katho-Olavi", "Thuliaga", "Vaimei-Laga"],
  },
};

const ANCESTRY_KEYS = Object.keys(ANCESTRIES);

export const CLASSES = ["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard", "noble", "commoner"] as const;

/** What a class adds to a name: a title before it, or an epithet after. */
const CLASS_STYLE: Record<string, { title?: Partial<Record<Gender, string[]>>; after?: string[]; nick?: string[] }> = {
  barbarian: { after: ["the Unbroken", "Bearclaw", "the Red", "Stormhowl", "the Wolf"] },
  bard: { after: ["Silvertongue", "the Nightingale", "Sweetstring", "of the Long Road"] },
  cleric: { title: { feminine: ["Sister", "Mother"], masculine: ["Brother", "Father"], neutral: ["Reverend", "Sibling"] } },
  druid: { after: ["Mossbrow", "of the Green", "Oakheart", "the Thornwise"] },
  fighter: { title: { feminine: ["Captain", "Sergeant"], masculine: ["Captain", "Sergeant"], neutral: ["Captain", "Sergeant"] }, after: ["the Bold", "Ironshield"] },
  monk: { title: { feminine: ["Sister"], masculine: ["Brother"], neutral: ["Master"] }, after: ["of the Quiet Hand", "Still Water"] },
  paladin: { title: { feminine: ["Dame"], masculine: ["Ser"], neutral: ["Ser"] }, after: ["the Oathsworn", "Dawnbringer"] },
  ranger: { after: ["the Wanderer", "Longstride", "of the Pines", "Hawkeye"] },
  rogue: { nick: ["Quickfingers", "Smiles", "Two Knives", "the Rat", "Whisper", "Lucky"] },
  sorcerer: { after: ["Stormborn", "the Bright", "Emberblood"] },
  warlock: { after: ["the Bound", "Hollow-Eyed", "of the Pact", "Nightcaller"] },
  wizard: { title: { feminine: ["Magister"], masculine: ["Magister"], neutral: ["Magister"] }, after: ["the Grey", "of the Seventh Tower", "Inkfinger"] },
  noble: { title: { feminine: ["Lady", "Baroness", "Countess"], masculine: ["Lord", "Baron", "Count"], neutral: ["Heir", "Lord"] } },
  commoner: {},
};

export type NameFilters = { gender: Gender; ancestry: string; klass: string };
export const ANY_FILTERS: NameFilters = { gender: "any", ancestry: "any", klass: "" };

/** A culture from the DM's own world, used like an ancestry. */
export type CultureSample = { id: string; name: string; given: string[]; family: string[] };

const models = new Map<string, NameModel>();
function model(key: string, samples: string[]) {
  let m = models.get(key);
  if (!m) models.set(key, (m = buildModel(samples)));
  return m;
}

/** Half the time a sample as written, half the time a new one grown from the samples. */
function fromList(key: string, samples: string[], rng: Rng) {
  if (samples.length < 3 || rng() < 0.5) return fresh(samples, rng);
  return generate(model(key, samples), rng) ?? fresh(samples, rng);
}

/** One person's name. Cultures from the DM's world can stand in for an ancestry. */
export function personName(f: NameFilters, rng: Rng, cultures: CultureSample[] = []): string {
  const gender: Exclude<Gender, "any"> = f.gender === "any" ? pick(["feminine", "masculine", "neutral"] as const, rng) : f.gender;
  const culture = cultures.find((c) => c.id === f.ancestry && c.given.length);
  let given: string;
  let family = "";
  let familyFirst = false;
  if (culture) {
    given = fromList(`c:${culture.id}`, culture.given, rng);
    if (culture.family.length) family = fromList(`cf:${culture.id}`, culture.family, rng);
  } else {
    const key = ANCESTRIES[f.ancestry] ? f.ancestry : pick(ANCESTRY_KEYS, rng);
    const set = ANCESTRIES[key];
    const g = gender === "neutral" ? pick(["feminine", "masculine"] as const, rng) : gender;
    given = fromList(`${key}:${g}`, set[g], rng);
    family = fromList(`${key}:family`, set.family, rng);
    familyFirst = Boolean(set.familyFirst);
  }
  const base = family ? (familyFirst ? `${family} ${given}` : `${given} ${family}`) : given;
  const style = CLASS_STYLE[f.klass];
  if (!style) return base;
  if (style.nick && rng() < 0.8) return family ? `${given} “${fresh(style.nick, rng)}” ${family}` : `${given} “${fresh(style.nick, rng)}”`;
  const titles = style.title?.[gender];
  if (titles && (!style.after || rng() < 0.6)) return `${fresh(titles, rng)} ${base}`;
  if (style.after) return `${given} ${fresh(style.after, rng)}`;
  return base;
}


const KINDS: Record<string, "person" | "place" | "group" | "thing" | "divine" | "story"> = {
  npc: "person",
  pc: "person",
  location: "place",
  site: "place",
  room: "place",
  shop: "place",
  plane: "place",
  faction: "group",
  church: "group",
  item: "thing",
  loot: "thing",
  deity: "divine",
  scene: "story",
  encounter: "story",
  event: "story",
  thread: "story",
  arc: "story",
  journey: "story",
  situation: "story",
  front: "story",
  secret: "story",
  clue: "story",
  rumor: "story",
};

/** Which kind of name a type takes, or null when a random name makes no sense for it. */
export function nameKind(type: string) {
  return KINDS[type] ?? null;
}

/** A random name for any type that has a name generator, or null. */
export function randomName(type: string, f: NameFilters, rng: Rng, cultures: CultureSample[] = []): string | null {
  switch (nameKind(type)) {
    case "person":
      return personName(f, rng, cultures);
    case "place":
      if (type === "shop" || rng() < 0.2) return `The ${fresh(TAVERN_A, rng)} ${fresh(TAVERN_B, rng)}`;
      if (type !== "location" && rng() < 0.25) return fresh(PLACE_C, rng);
      return `${fresh(PLACE_A, rng)}${fresh(PLACE_B, rng)}`;
    case "group":
      return `The ${fresh(FACTION_A, rng)} ${fresh(FACTION_B, rng)}`;
    case "thing":
      return `The ${fresh(ITEM_A, rng)} ${fresh(ITEM_B, rng)}`;
    case "divine":
      return rng() < 0.5 ? cap(fresh(DEITY_A, rng)) : `${personName({ ...ANY_FILTERS, ancestry: "elf" }, rng).split(" ")[0]}, ${fresh(DEITY_A, rng)}`;
    case "story":
      // A secret or a rumor is named by what it says, so it gets a line, not a title.
      return ["secret", "clue", "rumor"].includes(type) ? null : `${fresh(EVENT, rng)} at ${fresh(AT, rng)}`;
  }
  return null;
}


/** Whether the type has a random name, without rolling one. */
export function hasNameRoll(type: string) {
  return nameKind(type) !== null && !["secret", "clue", "rumor"].includes(type);
}

/** Whether the type has a random one-liner. */
export function hasLineRoll(type: string) {
  return nameKind(type) !== null;
}

/** A random one-liner for the type, or null when there's no table for it. */
export function randomLine(type: string, rng: Rng, names: { npcs: string[]; places: string[] } = { npcs: [], places: [] }): string | null {
  switch (nameKind(type)) {
    case "person":
      return `${cap(fresh(ROLES, rng))} who wants ${fresh(WANTS, rng)}; ${fresh(QUIRKS, rng)}.`;
    case "place":
      return `Run by ${fresh(OWNERS, rng)}: ${fresh(SIGHTS, rng)}, and it smells of ${fresh(SMELLS, rng)}.`;
    case "group":
      return `They want to ${fresh(AIMS, rng)}, and most of the town doesn't know they exist.`;
    case "thing":
      return `An old heirloom that ${fresh(POWERS, rng)}.`;
    case "divine":
      return `A forgotten power whose priests ${fresh(T.PRIESTS, rng)}.`;
    case "story": {
      if (type === "secret" || type === "clue") return `${names.npcs.length ? fresh(names.npcs, rng) : "Someone trusted"} ${fresh(SECRETS, rng)}.`;
      return fresh(COMPLICATIONS, rng);
    }
  }
  return null;
}

/** Tables for the full form's text fields, by type then field key. */
const FIELD_TABLES: Record<string, Record<string, readonly string[]>> = {
  npc: {
    role: ROLES.map(cap),
    want: WANTS.map(cap),
    voice: VOICES.flatMap((v) => QUIRKS.slice(0, 12).map((q) => `${cap(v)}; ${q}`)),
    pressure: T.PRESSURE,
    like: T.ARCHETYPES,
  },
};

/** A random value for a text field in the full form, or null when there's no table. */
export function randomField(type: string, key: string, rng: Rng): string | null {
  const t = FIELD_TABLES[type]?.[key];
  return t?.length ? fresh(t, rng) : null;
}

export function hasFieldTable(type: string, key: string) {
  return Boolean(FIELD_TABLES[type]?.[key]?.length);
}
