// Sample session zero data for the previews (no database).
import type { ZeroAnswer, ZeroPc } from "@/features/zero/data";
import { id } from "../sample";

export const sampleGuide = {
  id: id(960),
  name: "Campaign guide",
  summary: "A fog-bound harbor town where every debt comes due",
  fields: {
    tone: "Grim and grounded, with room for jokes.",
    char_rules: "Level 1. Standard array or point buy. Any 2024 book.",
    table_rules: "Roll in the open. No PvP without both players agreeing.",
    schedule: "Every other Friday, 6–10 pm",
    lines: "Harm to children\nSpiders, described in detail",
    veils: "Torture\nRomance beyond a kiss",
    x_card: "Anyone can tap the X card to skip what's happening, no reason needed.",
    check_ins: "Quick check-in at the break.",
    genre: "A swampy port where every debt comes due, and the PCs decide who pays.",
    genre_favorites: "Jo · The Witcher · hard choices with no clean answer\nSam · Pirates of the Caribbean · double-crosses",
    conflicts: "The Tide Guild wants the old lighthouse the council just sold\nSmugglers are bribing the lamp keeper\nThe tide is rising a little every year",
    conflicts_picked: "Smugglers are bribing the lamp keeper",
  },
};

export const pcs: ZeroPc[] = [
  { id: id(50), name: "Rook", summary: "Human fighter 1", status: "active", fields: { player: "Sam", goals: "Pay off his brother's debt to the Tide Guild", bonds: `@[Mira](${id(51)}) — she patched him up after a dock brawl` } },
  { id: id(51), name: "Mira", summary: "Tiefling warlock 1", status: "active", fields: { player: "Jo" } },
  { id: id(52), name: "Tamsin", summary: "Halfling rogue 1", status: "active", fields: { player: "Alex", goals: "Find out who sold her out", fears: "Being caged", ties: "Old Brann at the Drowned Eel", hooks: "Her fence was a Guild informant", dm_secrets: "She took the ledger page" } },
];

export const answers: ZeroAnswer[] = [{ id: id(970), name: "The Bell Mother", summary: "What god does your character distrust, and why?", md: "" }];

export const sampleCast = [
  { id: id(961), name: "The Lamp Keepers", type: "faction", summary: "Keep the lighthouse lit, for a price", fields: {} },
  { id: id(962), name: "Old Wick", type: "npc", summary: "Takes bribes in salt, not coin", fields: {} },
];
