// Random ideas for the Homebrew workshop: names and weapon or armor picks. Pure; pass an rng
// (Math.random in the app, a seeded one in tests).

import type { HomebrewKind } from "./homebrew";

type Rng = () => number;
const pick = <T,>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length) % list.length];

const PLACE = ["Bog", "Ash", "Brine", "Hollow", "Grave", "Thorn", "Mire", "Cinder", "Frost", "Gloom", "Salt", "Rust", "Bone", "Storm", "Moss", "Dusk", "Iron", "Shard"];
const BEAST = ["Wight", "Lurker", "Stalker", "Hag", "Crawler", "Horror", "Drake", "Fiend", "Shambler", "Wraith", "Troll", "Hound", "Spider", "Serpent", "Revenant", "Golem", "Mauler", "Witch"];
const ADJ = ["Hungry", "Pale", "Twice-Born", "Grinning", "Hollow-Eyed", "Weeping", "Ancient", "Restless"];

const SPELL_NOUN = ["Lash", "Ward", "Lance", "Veil", "Chains", "Bloom", "Tide", "Whisper", "Brand", "Mantle", "Shroud", "Volley", "Snare", "Pulse"];
const SPELL_ADJ = ["Brine", "Ember", "Grave", "Thorn", "Frost", "Storm", "Shadow", "Silver", "Ashen", "Verdant", "Hollow", "Radiant"];
const WIZARD = ["Vessa", "Marrow", "Orrin", "Talwyn", "Ysolde", "Corvin", "Hesk", "Aldric", "Mirel", "Thane"];

const ITEM_THING = ["Shell", "Lantern", "Cloak", "Ring", "Amulet", "Boots", "Gauntlets", "Circlet", "Horn", "Mask", "Key", "Compass", "Bell", "Quill"];
const WEAPON_THING = ["Blade", "Edge", "Fang", "Reaver", "Splitter", "Thorn", "Talon", "Bite", "Song", "Promise"];
const OWNER = ["Tidecaller's", "Wanderer's", "Gravewarden's", "Stormbinder's", "Lamplighter's", "Saltwife's", "Ashborn's", "Duskwalker's"];
const OF = ["of Embers", "of the Deep", "of Whispers", "of Last Light", "of Ash", "of the Hollow King", "of Salt and Iron", "of Quiet Steps"];

/** A name idea for a monster, spell or item. Weapons and armor get weapon-like names. */
export function randomName(kind: HomebrewKind, rng: Rng = Math.random, itemBase = ""): string {
  if (kind === "creature") {
    const r = rng();
    return r < 0.75 ? `${pick(PLACE, rng)} ${pick(BEAST, rng)}` : `${pick(ADJ, rng)} ${pick(BEAST, rng)}`;
  }
  if (kind === "spell") return rng() < 0.5 ? `${pick(SPELL_ADJ, rng)} ${pick(SPELL_NOUN, rng)}` : `${pick(WIZARD, rng)}'s ${pick(SPELL_ADJ, rng)} ${pick(SPELL_NOUN, rng)}`;
  const thing = itemBase === "Weapon" ? pick(WEAPON_THING, rng) : pick(ITEM_THING, rng);
  return rng() < 0.5 ? `${pick(OWNER, rng)} ${thing}` : `${thing} ${pick(OF, rng)}`;
}

export const randomFrom = <T,>(list: readonly T[], rng: Rng = Math.random): T => pick(list, rng);
