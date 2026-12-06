"use client";

import {
  ABILITIES,
  abilityTitle,
  armorClass,
  formatCr,
  initiative,
  legendaryUses,
  mod,
  saves,
  signed,
  skills,
  splitRolls,
  type Ability,
  type MonsterData,
} from "./monster";
import { safeImage } from "./entry";
import { EntryPicture } from "./entry-picture";

/**
 * 2024-layout stat block (T-05.04.01) with clickable attack and damage rolls.
 * Shows only what the data holds; derived numbers are labelled.
 */
export function StatBlock({ m, source, onRoll }: { m: MonsterData; source?: string; onRoll?: (label: string, formula: string) => void }) {
  const ac = armorClass(m);
  const init = initiative(m);
  const sv = saves(m);
  const sk = skills(m);
  const speed = Object.entries(m.speed ?? {})
    .filter(([k]) => k !== "hover")
    .map(([k, v]) => (k === "walk" ? String(v) : `${k[0].toUpperCase()}${k.slice(1)} ${v}`))
    .join(", ");
  const senses = Object.entries(m.senses ?? {})
    .filter(([k]) => k !== "passive_perception")
    .map(([k, v]) => `${k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())} ${v}`);
  if (m.senses?.passive_perception !== undefined) senses.push(`Passive Perception ${m.senses.passive_perception}`);
  const condImm = (m.condition_immunities ?? []).map((c) => (typeof c === "string" ? c : c.name));
  const legendary = legendaryUses(m);
  const line = (label: string, value?: string | null) =>
    value ? (
      <p>
        <b className="font-semibold">{label}</b> {value}
      </p>
    ) : null;
  const cap = (list?: string[]) => (list?.length ? list.map((s) => s.replace(/^./, (c) => c.toUpperCase())).join(", ") : null);

  return (
    <article className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4 text-sm" aria-label={`${m.name} stat block`}>
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
        <h3 className="text-lg font-semibold leading-tight">{m.name}</h3>
        <p className="text-muted italic">
          {[m.size, m.type && `${m.type}${m.subtype ? ` (${m.subtype})` : ""}`].filter(Boolean).join(" ")}
          {m.alignment ? `, ${m.alignment}` : ""}
        </p>
        </div>
        <EntryPicture src={safeImage(m.image)} name={m.name} />
      </header>
      <div className="grid grid-cols-2 gap-x-3 border-y border-border py-2">
        <p>
          <b className="font-semibold">AC</b> {ac ?? "?"}
        </p>
        <p title={init.printed ? undefined : "Dex modifier. The printed initiative is not in this data and may be higher."}>
          <b className="font-semibold">Initiative</b>{" "}
          <RollButton formula={`1d20${signed(init.modifier)}`} label={`${m.name} initiative`} onRoll={onRoll}>
            {signed(init.modifier)} ({10 + init.modifier})
          </RollButton>
          {!init.printed && <span className="text-xs text-warn"> Dex only</span>}
        </p>
        <p className="col-span-2">
          <b className="font-semibold">HP</b> {m.hit_points ?? "?"}
          {(m.hit_points_roll || m.hit_dice) && (
            <>
              {" "}
              (<RollButton formula={(m.hit_points_roll || m.hit_dice)!.replace(/\s+/g, "")} label={`${m.name} HP`} onRoll={onRoll}>{m.hit_points_roll || m.hit_dice}</RollButton>)
            </>
          )}
        </p>
        {speed && (
          <p className="col-span-2">
            <b className="font-semibold">Speed</b> {speed}
          </p>
        )}
      </div>
      <table className="w-full table-fixed text-center font-mono text-xs tabular-nums">
        <thead className="text-muted">
          <tr>
            {ABILITIES.map(([abbr]) => (
              <th key={abbr} className="font-medium">
                {abbr}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {ABILITIES.map(([abbr, key]) => {
              const score = m[key];
              return <td key={abbr}>{score ?? "?"}</td>;
            })}
          </tr>
          <tr className="text-muted">
            {ABILITIES.map(([abbr, key, short]) => {
              const score = m[key] ?? 10;
              const s = sv[short];
              return (
                <td key={abbr} title={s !== undefined ? "Save (proficient)" : "Modifier / save"}>
                  <RollButton formula={`1d20${signed(s ?? mod(score))}`} label={`${m.name} ${abbr} save`} onRoll={onRoll}>
                    {signed(mod(score))}
                    {s !== undefined && s !== mod(score) ? ` / ${signed(s)}` : ""}
                  </RollButton>
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
      <div className="flex flex-col gap-0.5">
        {line("Skills", Object.keys(sk).length ? Object.entries(sk).map(([k, v]) => `${k} ${signed(v)}`).join(", ") : null)}
        {line("Vulnerabilities", cap(m.damage_vulnerabilities))}
        {line("Resistances", cap(m.damage_resistances))}
        {line("Immunities", [cap(m.damage_immunities), cap(condImm)].filter(Boolean).join("; ") || null)}
        {line("Gear", Array.isArray(m.gear) ? m.gear.join(", ") : m.gear)}
        {line("Senses", senses.join(", ") || null)}
        {line("Languages", m.languages || "None")}
        <p>
          <b className="font-semibold">CR</b> {formatCr(m.challenge_rating)}
          {m.xp ? ` (XP ${m.xp.toLocaleString("en-US")}${m.xp_in_lair ? `, or ${m.xp_in_lair.toLocaleString("en-US")} in lair` : ""}; ` : " ("}
          PB {m.proficiency_bonus ? signed(m.proficiency_bonus) : "?"})
        </p>
      </div>
      <Section title="Traits" list={m.special_abilities} onRoll={onRoll} />
      <Section title="Actions" list={m.actions} onRoll={onRoll} />
      <Section title="Bonus Actions" list={m.bonus_actions} onRoll={onRoll} />
      <Section title="Reactions" list={m.reactions} onRoll={onRoll} />
      <Section
        title="Legendary Actions"
        intro={m.legendary_actions_intro || (m.legendary_actions?.length && legendary === null ? "Uses per round not in this data; check the book." : undefined)}
        list={m.legendary_actions}
        onRoll={onRoll}
      />
      {source && <p className="text-xs text-muted">Source: {source}</p>}
    </article>
  );
}

function Section({ title, list, intro, onRoll }: { title: string; list?: Ability[]; intro?: string; onRoll?: (l: string, f: string) => void }) {
  if (!list?.length) return null;
  return (
    <section className="flex flex-col gap-1">
      <h4 className="border-b border-accent text-sm font-semibold text-accent">{title}</h4>
      {intro && <p className="text-muted">{intro}</p>}
      {list.map((a, i) => (
        <p key={i}>
          <b className="font-semibold italic">{abilityTitle(a)}.</b>{" "}
          {splitRolls(a.desc ?? "", a.name).map((p, j) =>
            p.formula ? (
              <RollButton key={j} formula={p.formula} label={p.label!} onRoll={onRoll}>
                {p.text}
              </RollButton>
            ) : (
              <span key={j}>{p.text}</span>
            ),
          )}
        </p>
      ))}
    </section>
  );
}

function RollButton({ formula, label, onRoll, children }: { formula: string; label: string; onRoll?: (l: string, f: string) => void; children: React.ReactNode }) {
  if (!onRoll) return <>{children}</>;
  return (
    <button type="button" onClick={() => onRoll(label, formula)} className="rounded px-0.5 font-medium text-accent underline decoration-dotted underline-offset-2 hover:bg-accent-soft" title={`Roll ${formula}`}>
      {children}
    </button>
  );
}
