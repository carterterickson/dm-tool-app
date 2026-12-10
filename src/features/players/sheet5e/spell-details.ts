import "server-only";
import { derive, readSheet } from "./derive";
import { SPELL_DETAILS } from "./spell-details.gen";
import type { SpellDetail } from "./types";

/** Full spell cards for just these names (card #496), so a page sends only what it shows. */
export function spellDetailsFor(names: string[]): Record<string, SpellDetail> {
  const out: Record<string, SpellDetail> = {};
  for (const n of names) {
    const hit = SPELL_DETAILS[n.trim().toLowerCase()];
    if (hit) out[n.trim().toLowerCase()] = hit;
  }
  return out;
}

/** Every spell a character can cast: the saved list plus the full sheet's own and always-prepared ones. */
export function spellDetailsForSheet(saved: string[], dnd5e: unknown) {
  const names = [...saved];
  if (dnd5e) {
    const s = readSheet(dnd5e);
    names.push(...s.spells.map((x) => x.name), ...derive(s).autoSpells.map((x) => x.name));
  }
  return spellDetailsFor(names);
}
