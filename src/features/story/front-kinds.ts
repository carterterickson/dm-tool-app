/**
 * Kinds of front (danger types), Carter's pick C on review #308 (Dec 7 2026): Dungeon World's
 * 5 groups and 28 kinds with their impulses (https://roll20.net/compendium/dw/Fronts), 17 kinds
 * common in D&D, a Natural forces group, and "Something else…" to write your own.
 */
export type FrontKind = { name: string; impulse: string; dnd?: boolean };
export type FrontGroup = { label: string; kinds: FrontKind[] };

const k = (name: string, impulse: string, dnd?: boolean): FrontKind => ({ name, impulse, ...(dnd ? { dnd } : {}) });

export const FRONT_GROUPS: FrontGroup[] = [
  {
    label: "Ambitious organizations",
    kinds: [
      k("misguided good", "to do what is “right” no matter the cost"),
      k("thieves guild", "to take by subterfuge"),
      k("cult", "to infest from within"),
      k("religious organization", "to establish and follow doctrine"),
      k("corrupt government", "to maintain the status quo"),
      k("cabal", "to absorb those in power, to grow"),
      k("noble house", "to rise above its rivals", true),
      k("merchant company", "to control the trade", true),
      k("rival adventurers", "to get there first and take the glory", true),
      k("spy network", "to know every secret and sell it", true),
      k("military order", "to impose order by the sword", true),
      k("pirates or bandits", "to take what they can and vanish", true),
    ],
  },
  {
    label: "Planar forces",
    kinds: [
      k("god", "to gather worshippers"),
      k("demon prince", "to open the gates of Hell"),
      k("elemental lord", "to tear down creation to its component parts"),
      k("force of chaos", "to destroy all semblance of order"),
      k("choir of angels", "to pass judgement"),
      k("construct of law", "to eliminate perceived disorder"),
      k("fey court", "to bargain, bind and be amused", true),
      k("far realm horror", "to remake the world in its own shape", true),
    ],
  },
  {
    label: "Arcane enemies",
    kinds: [
      k("lord of the undead", "to seek true immortality"),
      k("power-mad wizard", "to seek magical power"),
      k("sentient artifact", "to find a worthy wielder"),
      k("ancient curse", "to ensnare"),
      k("chosen one", "to fulfill or resent their destiny"),
      k("dragon", "to hoard gold and jewels, to protect the clutch"),
      k("hag coven", "to strike bargains that ruin", true),
      k("vampire lord", "to feed and rule from the shadows", true),
      k("mind-bending tyrant", "to enslave minds", true),
    ],
  },
  {
    label: "Hordes",
    kinds: [
      k("wandering barbarians", "to grow strong, to drive their enemies before them"),
      k("humanoid vermin", "to breed, to multiply and consume"),
      k("underground dwellers", "to defend the complex from outsiders"),
      k("plague of the undead", "to spread"),
      k("beast swarm", "to feed", true),
      k("giant clan", "to take back the lands below", true),
    ],
  },
  {
    label: "Cursed places",
    kinds: [
      k("abandoned tower", "to draw in the weak-willed"),
      k("unholy ground", "to spawn evil"),
      k("elemental vortex", "to grow, to tear apart reality"),
      k("dark portal", "to disgorge demons"),
      k("shadowland", "to corrupt or consume the living"),
      k("place of power", "to be controlled or tamed"),
      k("haunted ruin", "to keep the living from forgetting", true),
    ],
  },
  {
    label: "Natural forces",
    kinds: [
      k("disaster", "to strike without warning and leave ruin", true),
      k("famine or drought", "to starve the land slowly", true),
      k("sickness", "to spread from the weak to the strong", true),
    ],
  },
];

/** Before Dec 7 the dropdown held the group names; saved fronts keep them. */
export const LEGACY_KINDS = ["ambitious organization", "planar force", "arcane enemy", "horde", "cursed place"];

export const FRONT_KINDS = FRONT_GROUPS.flatMap((g) => g.kinds);

export function frontImpulse(kind: string): string {
  return FRONT_KINDS.find((x) => x.name === kind.trim().toLowerCase())?.impulse ?? "";
}

/** Kinds already used in the world that aren't in the list: written by the DM, offered again. */
export function ownKinds(used: (string | undefined)[]): string[] {
  const known = new Set([...FRONT_KINDS.map((x) => x.name), ...LEGACY_KINDS]);
  return [...new Set(used.map((u) => u?.trim()).filter((u): u is string => !!u && !known.has(u.toLowerCase())))].sort();
}

/** Grouped options for a dropdown: the list, plus "Your kinds" when the world has any. */
export function frontKindGroups(own: string[] = []): { label: string; options: string[] }[] {
  const groups = FRONT_GROUPS.map((g) => ({ label: g.label, options: g.kinds.map((x) => x.name) }));
  return own.length ? [...groups, { label: "Your kinds", options: own }] : groups;
}
