// Builds src/features/players/sheet5e/srd.gen.ts: the D&D 5e 2024 rules a character sheet needs
// (classes, subclasses, species, backgrounds, weapons, armor, spells), from SRD 5.2.1 (CC-BY-4.0)
// as published by 5e-bits/5e-database, pinned to the same commit as supabase/seed/srd_2024.sql.
//
// Usage: download the JSON files into a folder, then
//   node scripts/srd-sheet.gen.mjs <folder>
// Files: 5e-SRD-{Classes,Levels,Features,Subclasses,Species,Subspecies,Traits,Backgrounds,Feats,Equipment,Spells}.json
// from https://raw.githubusercontent.com/5e-bits/5e-database/a6212beb4b278917c2cff41c2b04c4ef4f3e0d6f/src/2024/en/
import fs from "node:fs";
import path from "node:path";

const dir = process.argv[2];
if (!dir) throw new Error("Give the folder with the 5e-SRD-*.json files");
const read = (n) => JSON.parse(fs.readFileSync(path.join(dir, `5e-SRD-${n}.json`), "utf8"));
const [classes, levels, features, subclasses, species, subspecies, traits, backgrounds, feats, equipment, spells] = [
  "Classes", "Levels", "Features", "Subclasses", "Species", "Subspecies", "Traits", "Backgrounds", "Feats", "Equipment", "Spells",
].map(read);

/** First sentence or two, plain text, at most ~220 characters: a reminder, not the rule text. */
function short(text) {
  const t = String(Array.isArray(text) ? text.join(" ") : text ?? "")
    .replace(/\*\*|_|#+ /g, "")
    .replace(/\s*\n\s*/g, " ")
    .replace(/(\w)- (\w)/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
  if (t.length <= 220) return t;
  const cut = t.slice(0, 220);
  const stop = cut.lastIndexOf(". ");
  return stop > 80 ? cut.slice(0, stop + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}
const ab = (r) => r.index;
const featureText = new Map(features.map((f) => [f.index, short(f.description)]));
const traitBy = new Map(traits.map((t) => [t.index, t]));
const SKILL = (p) => (p.index.startsWith("skill-") ? p.name.replace(/^Skill: /, "") : null);

const outClasses = classes.map((c) => {
  const lv = levels.filter((l) => l.class?.index === c.index && !l.subclass).sort((a, b) => a.level - b.level);
  const subs = subclasses.filter((s) => s.class.index === c.index);
  const choice = c.proficiency_choices?.[0];
  return {
    id: c.index,
    name: c.name,
    hitDie: Number(c.hit_die),
    saves: c.saving_throws.map(ab),
    spellAbility: c.spellcasting?.spellcasting_ability?.index ?? null,
    profs: c.proficiencies.filter((p) => !p.index.startsWith("saving-throw")).map((p) => p.name.replace(/^Tool: /, "")),
    skillChoose: choice ? { n: choice.choose, from: choice.from.options.map((o) => SKILL(o.item)).filter(Boolean) } : { n: 0, from: [] },
    levels: lv.map((l) => ({
      features: l.features.filter((f) => !/ Subclass$/.test(f.name) || true).map((f) => ({ name: f.name, text: featureText.get(f.index) ?? "" })),
      slots: l.spellcasting ? Array.from({ length: 9 }, (_, i) => l.spellcasting[`spell_slots_level_${i + 1}`] ?? 0) : [],
      cantrips: l.spellcasting?.cantrips_known ?? 0,
      prepared: l.spellcasting?.prepared_spells ?? 0,
      extra: l.class_specific ?? {},
    })),
    subclasses: subs.map((s) => ({
      id: s.index,
      name: s.name,
      features: (s.features ?? []).map((f) => ({ name: f.name, level: f.level, text: short(f.description) })),
    })),
  };
});

const outSpecies = species.map((s) => ({
  id: s.index,
  name: s.name,
  speed: s.speed,
  sizes: s.size_options ? s.size_options.from.options.map((o) => o.size) : [s.size ?? "Medium"],
  traits: s.traits.map((t) => ({ name: t.name, text: short(traitBy.get(t.index)?.description) })),
  sub: subspecies
    .filter((x) => x.species.index === s.index)
    .map((x) => ({
      id: x.index,
      name: x.name.replace(/^[^:]+: /, ""),
      traits: x.traits.map((t) => ({ name: t.name, level: t.level ?? 1, text: short(traitBy.get(t.index)?.description), spell: traitBy.get(t.index)?.spells?.[0]?.spell?.name })),
    })),
}));

const outBackgrounds = backgrounds.map((b) => ({
  id: b.index,
  name: b.name,
  abilities: b.ability_scores.map(ab),
  feat: b.feat.note ? `${b.feat.name} (${b.feat.note})` : b.feat.name,
  skills: b.proficiencies.map(SKILL).filter(Boolean),
  tools: b.proficiencies.filter((p) => p.index.startsWith("tool-")).map((p) => p.name.replace(/^Tool: /, "")),
}));

const outFeats = feats.map((f) => ({ name: f.name, type: f.type, text: short(f.description) }));

const cat = (e) => new Set((e.equipment_categories ?? []).map((c) => c.index));
const outWeapons = equipment
  .filter((e) => cat(e).has("weapons") && e.damage)
  .map((e) => {
    const c = cat(e);
    return {
      name: e.name,
      dice: e.damage.damage_dice,
      type: e.damage.damage_type.name.toLowerCase(),
      kind: c.has("martial-weapons") ? "martial" : "simple",
      ranged: c.has("ranged-weapons"),
      props: (e.properties ?? []).map((p) => p.name),
      mastery: e.mastery?.name ?? "",
      range: e.range?.long ? `${e.range.normal}/${e.range.long}` : e.throw_range ? `5 · thrown ${e.throw_range.normal}/${e.throw_range.long}` : `${e.range?.normal ?? 5}`,
    };
  });
const outArmor = equipment
  .filter((e) => e.armor_class)
  .map((e) => {
    const c = cat(e);
    return {
      name: e.name,
      kind: c.has("shields") ? "shield" : c.has("heavy-armor") ? "heavy" : c.has("medium-armor") ? "medium" : "light",
      base: e.armor_class.base,
      dex: !!e.armor_class.dex_bonus,
      maxDex: e.armor_class.max_bonus ?? null,
      stealth: String(e.stealth_disadvantage) === "true",
    };
  });

const outSpells = spells
  .map((s) => ({
    name: s.name,
    level: Number(s.level),
    classes: (s.classes ?? []).map((c) => c.index),
    time: s.casting_time,
    range: s.range,
    conc: String(s.concentration) === "true",
    ritual: String(s.ritual) === "true",
  }))
  .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));

const body = `// GENERATED by scripts/srd-sheet.gen.mjs. Do not edit by hand.
// Source: SRD 5.2.1 by Wizards of the Coast, CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/),
// via 5e-bits/5e-database commit a6212beb. Feature and trait text is shortened to a reminder.
import type { SrdArmor, SrdBackground, SrdClass, SrdFeat, SrdSpecies, SrdSpell, SrdWeapon } from "./types";

export const CLASSES: SrdClass[] = ${JSON.stringify(outClasses)};
export const SPECIES: SrdSpecies[] = ${JSON.stringify(outSpecies)};
export const BACKGROUNDS: SrdBackground[] = ${JSON.stringify(outBackgrounds)};
export const FEATS: SrdFeat[] = ${JSON.stringify(outFeats)};
export const WEAPONS: SrdWeapon[] = ${JSON.stringify(outWeapons)};
export const ARMOR: SrdArmor[] = ${JSON.stringify(outArmor)};
export const SPELLS: SrdSpell[] = ${JSON.stringify(outSpells)};
`;
const out = new URL("../src/features/players/sheet5e/srd.gen.ts", import.meta.url);
fs.writeFileSync(out, body);
console.log(`wrote ${out.pathname}: ${(body.length / 1024).toFixed(0)} KB, ${outClasses.length} classes, ${outSpecies.length} species, ${outSpells.length} spells`);

// Spell details for My turn (card #496): server-only, so the page sends just the character's spells.
const clean = (t) => String(t ?? "").replace(/\*\*|_|#+ /g, "").replace(/(\w)- (\w)/g, "$1$2").replace(/[ \t]+/g, " ").trim();
const SHAPES = "Sphere|Cone|Cube|Line|Cylinder|Emanation|Square|Circle|Radius|Wall";
const outDetails = Object.fromEntries(
  spells.map((s) => {
    const desc = clean(s.description);
    const [main, ...more] = desc.split(/\s*(?=(?:Cantrip Upgrade|Using a Higher-Level Spell Slot)\.)/);
    const area = desc.match(new RegExp(`(\\d+)-foot(?:[- ](?:radius|long|wide|tall|high))?[,]?(?: [\\d-]+-foot-(?:wide|thick|high|tall))?[- ](${SHAPES})`, "i"));
    const save = desc.match(/(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/);
    const dmg = s.damage?.damage_at_slot_level ?? s.damage?.damage_at_character_level;
    const firstDmg = dmg ? String(Object.values(dmg)[0]) : (main.match(/(\d+d\d+(?: \+ \d+)?)(?: [A-Z]\w+)? damage/)?.[1] ?? "");
    const heal = /regains?\b[^.]*Hit Points/.test(main) ? (main.match(/regains?[^.]*?(\d+d\d+|\d+) (?:plus|Hit)/)?.[1] ?? "") : "";
    const up = [clean(s.higher_level), ...more.map((m) => m.trim())].filter(Boolean).join(" ").replace(/\s+/g, " ");
    return [
      s.name.toLowerCase(),
      {
        name: s.name,
        level: Number(s.level),
        school: s.school?.name ?? "",
        time: s.casting_time,
        range: s.range,
        components: [...(s.components ?? [])].join(", ") + (s.material ? ` (${clean(s.material)})` : ""),
        duration: (String(s.concentration) === "true" ? "Concentration, " : "") + s.duration,
        ritual: String(s.ritual) === "true",
        attack: s.attack_type ? `${s.attack_type[0].toUpperCase()}${s.attack_type.slice(1)} spell attack` : "",
        save: save ? save[1] : "",
        area: area ? `${area[1]} ft ${area[2][0].toUpperCase()}${area[2].slice(1).toLowerCase()}` : "",
        damage: firstDmg ? `${firstDmg}${s.damage?.damage_type?.name ? ` ${s.damage.damage_type.name}` : ""}` : "",
        heal,
        text: main.replace(/\s+/g, " ").trim().slice(0, 900),
        higher: up.slice(0, 400),
      },
    ];
  }),
);
const detailBody = `// GENERATED by scripts/srd-sheet.gen.mjs. Do not edit by hand. Server only (about 250 KB).
// Source: SRD 5.2.1 by Wizards of the Coast, CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/),
// via 5e-bits/5e-database commit a6212beb.
import "server-only";
import type { SpellDetail } from "./types";

export const SPELL_DETAILS: Record<string, SpellDetail> = ${JSON.stringify(outDetails)};
`;
const outD = new URL("../src/features/players/sheet5e/spell-details.gen.ts", import.meta.url);
fs.writeFileSync(outD, detailBody);
console.log(`wrote ${outD.pathname}: ${(detailBody.length / 1024).toFixed(0)} KB`);
