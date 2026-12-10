// D&D 5e (2024) character sheet: the rules data shapes (from the SRD) and the saved sheet shape.

export type Ability = "str" | "dex" | "con" | "int" | "wis" | "cha";
export type Note = { name: string; text: string };

export type SrdClass = {
  id: string;
  name: string;
  hitDie: number;
  saves: Ability[];
  spellAbility: Ability | null;
  profs: string[];
  skillChoose: { n: number; from: string[] };
  /** Index 0 is level 1. */
  levels: { features: Note[]; slots: number[]; cantrips: number; prepared: number; extra: Record<string, unknown> }[];
  subclasses: { id: string; name: string; features: (Note & { level: number })[] }[];
};
export type SrdSpecies = {
  id: string;
  name: string;
  speed: number;
  sizes: string[];
  traits: Note[];
  sub: { id: string; name: string; traits: (Note & { level: number; spell?: string })[] }[];
};
export type SrdBackground = { id: string; name: string; abilities: Ability[]; feat: string; skills: string[]; tools: string[] };
export type SrdFeat = { name: string; type: string; text: string };
export type SrdWeapon = { name: string; dice: string; type: string; kind: "simple" | "martial"; ranged: boolean; props: string[]; mastery: string; range: string };
export type SrdArmor = { name: string; kind: "light" | "medium" | "heavy" | "shield"; base: number; dex: boolean; maxDex: number | null; stealth: boolean };
export type SrdSpell = { name: string; level: number; classes: string[]; time: string; range: string; conc: boolean; ritual: boolean };

/** One attack row. `ability` "spell" uses the class's spellcasting ability. */
export type Attack = { name: string; ability: Ability | "spell"; prof: boolean; dice: string; type: string; range: string; notes: string };
export type SheetSpell = { name: string; level: number; source: string };
export type Item = { name: string; qty: number; note: string; equipped?: boolean };

/** What the player saves, kept under pc_sheets.stats.dnd5e. Anything derived is not stored. */
export type Sheet5e = {
  v: 1;
  species: string;
  sub: string;
  size: string;
  cls: string;
  level: number;
  subclass: string;
  background: string;
  alignment: string;
  scores: Record<Ability, number>;
  /** 1 = proficient, 2 = expertise. Skills from class/background are listed here too. */
  skills: Record<string, 1 | 2>;
  /** Hand-set numbers that win over the math, e.g. { ac: "16", hp_max: "30" }. */
  set: Partial<Record<"ac" | "hp_max" | "init" | "speed" | "passive" | `save_${Ability}`, string>>;
  armor: string;
  shield: boolean;
  hp: number | null;
  temp: number;
  hitDiceUsed: number;
  death: { ok: number; fail: number };
  inspiration: boolean;
  exhaustion: number;
  conditions: string[];
  attacks: Attack[];
  spells: SheetSpell[];
  slotsUsed: number[];
  /** Uses spent of limited features since they last came back, by key (see limited.ts). */
  uses: Record<string, number>;
  feats: Note[];
  extraFeatures: Note[];
  languages: string;
  otherProfs: string;
  gear: Item[];
  coins: Record<"cp" | "sp" | "ep" | "gp" | "pp", number>;
  attuned: string[];
  /** Quick notes on the sheet. */
  notes: string;
};

/** Full spell card for My turn (card #496), from spell-details.gen.ts or the compendium. */
export type SpellDetail = {
  name: string;
  level: number;
  school: string;
  time: string;
  range: string;
  components: string;
  duration: string;
  ritual: boolean;
  /** "Ranged spell attack" / "Melee spell attack", or "". */
  attack: string;
  /** The saving throw ability, e.g. "Dexterity", or "". */
  save: string;
  /** "20 ft Sphere", or "". */
  area: string;
  /** "8d6 Fire", or "". */
  damage: string;
  heal: string;
  text: string;
  higher: string;
};
