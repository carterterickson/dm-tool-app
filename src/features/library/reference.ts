// The same creature as another source prints it (the SRD in the DM's compendium). A
// block's read can only narrow a garbled value to a few candidates; when one of them is
// what the other printing says, that one is taken. Pure, so the review screen and the
// accuracy benchmark use it the same way.

import type { Monster } from "./parse-statblock";

export type Reference = {
  /** Where it comes from, for the note the DM sees ("SRD 5.2.1"). */
  source: string;
  name: string;
  /** The rules edition of the reference: only a 2024 reference is compared field by field with a 2024 block. */
  edition: "2014" | "2024";
  armor_class: number | null;
  hit_points: number | null;
  hit_dice: string | null;
  strength: number | null;
  dexterity: number | null;
  constitution: number | null;
  intelligence: number | null;
  wisdom: number | null;
  charisma: number | null;
  challenge_rating: number | null;
  xp: number | null;
};

const num = (v: unknown) => (typeof v === "number" ? v : null);

/** A reference from an SRD compendium entry (the 5e API's monster shape). */
export function toReference(
  data: Record<string, unknown>,
  source: string,
  edition: "2014" | "2024",
): Reference {
  const ac = Array.isArray(data.armor_class)
    ? num((data.armor_class[0] as { value?: unknown })?.value)
    : num(data.armor_class);
  const hp = num(data.hit_points);
  const roll =
    typeof data.hit_points_roll === "string" ? data.hit_points_roll : null;
  return {
    source,
    name: String(data.name ?? ""),
    edition,
    armor_class: ac,
    hit_points: hp,
    hit_dice: roll ? roll.replace(/\s+/g, "") : null,
    strength: num(data.strength),
    dexterity: num(data.dexterity),
    constitution: num(data.constitution),
    intelligence: num(data.intelligence),
    wisdom: num(data.wisdom),
    charisma: num(data.charisma),
    challenge_rating: num(data.challenge_rating),
    xp: num(data.xp),
  };
}

/** The fields a reference can speak to, how to read them from a block, and their label. */
export const REFERENCE_FIELDS: {
  field: keyof Reference & string;
  label: string;
  issueFields: string[];
  get: (m: Monster) => number | string | null;
  set: (m: Monster, v: number | string) => void;
}[] = [
  {
    field: "armor_class",
    label: "AC",
    issueFields: ["armor_class"],
    get: (m) => m.armor_class[0]?.value ?? null,
    set: (m, v) =>
      (m.armor_class = [{ ...(m.armor_class[0] ?? {}), value: Number(v) }]),
  },
  {
    field: "hit_points",
    label: "HP",
    issueFields: ["hit_points"],
    get: (m) => m.hit_points,
    set: (m, v) => (m.hit_points = Number(v)),
  },
  {
    field: "hit_dice",
    label: "Hit dice",
    issueFields: ["hit_dice"],
    get: (m) => (m.hit_dice ? m.hit_dice.replace(/\s+/g, "") : null),
    set: (m, v) => (m.hit_dice = String(v)),
  },
  ...(
    [
      ["strength", "STR"],
      ["dexterity", "DEX"],
      ["constitution", "CON"],
      ["intelligence", "INT"],
      ["wisdom", "WIS"],
      ["charisma", "CHA"],
    ] as const
  ).map(([k, label]) => ({
    field: k,
    label,
    issueFields: [k, "abilities"],
    get: (m: Monster) => m[k],
    set: (m: Monster, v: number | string) => (m[k] = Number(v)),
  })),
  {
    field: "challenge_rating",
    label: "CR",
    issueFields: ["challenge_rating"],
    get: (m) => m.challenge_rating,
    set: (m, v) => (m.challenge_rating = Number(v)),
  },
  {
    field: "xp",
    label: "XP",
    issueFields: ["xp"],
    get: (m) => m.xp,
    set: (m, v) => (m.xp = Number(v)),
  },
];
