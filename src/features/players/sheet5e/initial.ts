import { parseSaves, type SheetStats } from "../aids";
import { blankSheet, findClass, findSpecies, readSheet } from "./derive";
import { SPELLS } from "./srd.gen";
import type { Ability, Sheet5e } from "./types";

const NUM = /^[+−-]?\d{1,3}$/;

/**
 * The sheet a player starts from: their saved 5e sheet, or one made from the quick stats they (or
 * their DM) typed before the full sheet existed. Those typed numbers stay as "set by hand" until the
 * player clears them, so opening the new sheet never changes the party strip by itself.
 */
export function initialSheet(view: { stats: SheetStats; dnd5e?: unknown; spells: string[]; summary?: string; features?: string }): Sheet5e {
  if (view.dnd5e && typeof view.dnd5e === "object") return readSheet(view.dnd5e);
  const st = view.stats;
  const s = blankSheet();
  const words = `${st.class ?? ""} ${st.species ?? ""} ${view.summary ?? ""}`.toLowerCase().split(/[^a-z]+/);
  s.cls = findClass(st.class ?? "")?.id ?? words.map((w) => findClass(w)?.id).find(Boolean) ?? "";
  s.species = findSpecies(st.species ?? "")?.id ?? words.map((w) => findSpecies(w)?.id).find(Boolean) ?? "";
  const lv = Number(st.level);
  s.level = Number.isInteger(lv) && lv >= 1 && lv <= 20 ? lv : 1;
  for (const k of ["ac", "hp_max", "init", "speed", "passive"] as const) {
    const v = (st[k] ?? "").trim();
    if (NUM.test(v)) s.set[k] = v.replace("−", "-");
  }
  // Typed save bonuses ("Str +5, Con +4, adv. vs poison") stay set by hand; the leftover words become a note.
  const saves = parseSaves(st.saves ?? "");
  for (const [k, v] of Object.entries(saves.bonus)) if (v && NUM.test(v.trim())) s.set[`save_${k as Ability}`] = v.trim().replace("−", "-");
  // Hand-written features ("Name: what it does", one per line) carry over, so the first save keeps them.
  s.extraFeatures = (view.features ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 40)
    .map((l) => {
      const i = l.indexOf(":");
      return i > 0 && i <= 120 ? { name: l.slice(0, i).trim(), text: l.slice(i + 1).trim().slice(0, 600) } : { name: l.slice(0, 120), text: l.length > 120 ? l.slice(120, 720) : "" };
    });
  if (saves.rest.trim()) s.extraFeatures = [{ name: "Save notes", text: saves.rest.trim().slice(0, 600) }, ...s.extraFeatures].slice(0, 40);
  s.spells = view.spells.slice(0, 120).map((name) => ({ name, level: SPELLS.find((x) => x.name.toLowerCase() === name.toLowerCase())?.level ?? 0, source: "" }));
  return s;
}
