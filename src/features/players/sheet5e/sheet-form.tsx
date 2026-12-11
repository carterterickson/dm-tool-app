"use client";

// The player's full D&D 5e (2024) character sheet (card #493), layout C from the picks page:
// a left rail with abilities, saves, skills and senses that stays put, and section cards on the right.
// Everything that follows from the rules is worked out live (derive.ts); the server works it out
// again on save, so the numbers other screens read can't drift from what the player sees.
import { useMemo, useState, type ReactNode } from "react";
import { button, buttonQuiet, input, select } from "@/components/ui/styles";
import { ABILITIES, CONDITIONS, derive, findClass, findSpecies, signed } from "./derive";
import { ARMOR, BACKGROUNDS, CLASSES, FEATS, SPECIES, SPELLS, WEAPONS } from "./srd.gen";
import type { Ability, Attack, Sheet5e } from "./types";

type Links = { portrait_url: string; art_url: string; ddb_url: string };
type Story = { want: string; fear: string; voice: string; backstory: string };

const cardCls = "flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-[var(--shadow-card)]";
const h2 = "font-display text-base font-semibold";
const h3 = "text-[11px] font-semibold uppercase tracking-wide text-muted";
const tag = "shrink-0 whitespace-nowrap rounded-full border border-border px-1.5 text-[10.5px] font-medium text-muted";
const num = "font-semibold tabular-nums";
const small = "min-h-9 rounded-md border border-border bg-surface px-2 text-base sm:text-sm text-text";
const SECTIONS = [
  ["combat", "Combat"],
  ["attacks", "Attacks"],
  ["spells", "Spells"],
  ["features", "Features"],
  ["gear", "Gear"],
  ["story", "Who they are"],
] as const;
const ALIGNMENTS = ["Lawful good", "Neutral good", "Chaotic good", "Lawful neutral", "Neutral", "Chaotic neutral", "Lawful evil", "Neutral evil", "Chaotic evil", "Unaligned"];
const toInt = (v: string, d = 0) => (/^-?\d+$/.test(v.trim()) ? Number(v.trim()) : d);

function Card({ id, title, right, children }: { id?: string; title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section id={id ? `sheet-${id}` : undefined} className={`${cardCls} scroll-mt-20`} aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={h2}>{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

/** A proficiency dot: empty, filled (proficient) or ringed (expertise). */
function Dot({ prof, label, onClick }: { prof: 0 | 1 | 2; label: string; onClick?: () => void }) {
  const look = prof === 2 ? "bg-accent ring-2 ring-accent ring-offset-1 ring-offset-surface" : prof ? "bg-accent border-accent" : "border-muted";
  const dot = <span className={`inline-block size-2.5 shrink-0 rounded-full border-[1.5px] ${look}`} aria-hidden />;
  if (!onClick) return dot;
  return (
    <button type="button" onClick={onClick} aria-label={label} className="-m-2 grid size-8 shrink-0 place-items-center rounded-md hover:bg-surface-2">
      {dot}
    </button>
  );
}

function Vital({ label, value, sub, children }: { label: string; value: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-w-[4.5rem] flex-col items-center justify-center rounded-lg border border-border bg-surface px-2.5 py-1.5 text-center">
      <span className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">{label}</span>
      <span className="text-[22px] leading-tight font-bold tabular-nums">{value}</span>
      {sub && <span className="text-[11px] text-muted">{sub}</span>}
      {children}
    </div>
  );
}

/** A small number box for a value that comes from the math but can be set by hand. */
function SetBox({ label, value, set, onSet }: { label: string; value: number; set: string | undefined; onSet: (v: string | undefined) => void }) {
  return (
    <label className="flex flex-col gap-0.5 text-xs text-muted">
      {label}
      <span className="flex items-center gap-1">
        <input
          className={`${small} w-14 text-center`}
          inputMode="numeric"
          value={set ?? ""}
          placeholder={String(value)}
          onChange={(e) => onSet(e.target.value.trim() ? e.target.value.slice(0, 4) : undefined)}
          aria-label={`${label} set by hand (leave empty for ${value})`}
        />
        {set !== undefined && (
          <button type="button" className="text-xs text-accent underline" onClick={() => onSet(undefined)}>
            Use {value}
          </button>
        )}
      </span>
    </label>
  );
}

export function Sheet5eForm({
  name,
  summary,
  initial,
  links,
  story,
}: {
  name: string;
  summary: string;
  initial: Sheet5e;
  links: Links;
  story: Story;
}) {
  const [s, setS] = useState<Sheet5e>(initial);
  const [editAttack, setEditAttack] = useState<number | null>(null);
  const [spellPick, setSpellPick] = useState("");
  const [featPick, setFeatPick] = useState("");
  const d = useMemo(() => derive(s), [s]);
  const up = (patch: Partial<Sheet5e>) => setS((prev) => ({ ...prev, ...patch }));
  const sp = findSpecies(s.species);
  const cls = findClass(s.cls);
  const portrait = links.art_url || links.portrait_url;

  const cycleSkill = (skill: string) => {
    const cur: number = s.skills[skill] ?? 0;
    const next = { ...s.skills };
    if (cur === 0) next[skill] = 1;
    else if (cur === 1) next[skill] = 2;
    else delete next[skill];
    up({ skills: next });
  };
  const addWeapon = (wName: string) => {
    const w = WEAPONS.find((x) => x.name === wName);
    if (!w) return;
    const finesse = w.props.includes("Finesse");
    const ability: Ability = w.ranged || (finesse && d.mods.dex > d.mods.str) ? "dex" : "str";
    const prof = d.profs.some((p) => (w.kind === "simple" ? /Simple Weapons/i : /Martial Weapons/i).test(p) || p.toLowerCase().startsWith(w.name.toLowerCase().slice(0, 6)));
    const notes = [w.props.join(", "), w.mastery && `Mastery: ${w.mastery}`].filter(Boolean).join(" · ");
    up({ attacks: [...s.attacks, { name: w.name, ability, prof, dice: w.dice, type: w.type, range: w.ranged ? `${w.range} ft` : `${w.range} ft`, notes }] });
  };
  const setAttack = (i: number, patch: Partial<Attack>) => up({ attacks: s.attacks.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
  const addSpell = (spellName: string) => {
    const hit = SPELLS.find((x) => x.name.toLowerCase() === spellName.trim().toLowerCase());
    const nameOk = hit?.name ?? spellName.trim();
    if (!nameOk || s.spells.some((x) => x.name === nameOk)) return;
    up({ spells: [...s.spells, { name: nameOk, level: hit?.level ?? 0, source: cls?.name ?? "" }] });
    setSpellPick("");
  };
  const addFeat = (featName: string) => {
    const f = FEATS.find((x) => x.name === featName);
    if (!f || s.feats.some((x) => x.name === f.name)) return;
    up({ feats: [...s.feats, { name: f.name, text: f.text }] });
    setFeatPick("");
  };

  // Spells grouped by level: the ones the species gives, then the player's own.
  const spellRows = [
    ...d.autoSpells.map((x) => ({ name: x.name, level: x.level, source: x.source + (x.note ? ` · ${x.note}` : ""), auto: true })),
    ...s.spells.map((x) => ({ ...x, auto: false })),
  ];
  const spellLevels = [...new Set(spellRows.map((x) => x.level))].sort((a, b) => a - b);
  const classSpellNames = new Set(SPELLS.filter((x) => cls && x.classes.includes(cls.id)).map((x) => x.name));
  const slotLevels = d.slots.flatMap((n, i) => (n ? [{ level: i + 1, n }] : []));
  const skillsChosen = Object.entries(s.skills).filter(([k, v]) => v && d.classSkills.from.includes(k) && !BACKGROUNDS.find((b) => b.id === s.background)?.skills.includes(k)).length;

  const rail = (
    <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-16">
      <section className={cardCls} aria-label="Abilities and saving throws">
        <div className="flex items-center gap-3">
          {portrait ? (
            // eslint-disable-next-line @next/next/no-img-element -- player-supplied URL, any host
            <img src={links.portrait_url || portrait} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
          ) : (
            <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-accent-soft font-display text-2xl text-accent" aria-hidden>
              {name.slice(0, 1)}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="truncate font-display text-2xl font-semibold tracking-tight">{name}</h1>
            <p className="truncate text-sm text-muted">
              {[sp?.name, cls && `${cls.name} ${s.level}`, BACKGROUNDS.find((b) => b.id === s.background)?.name].filter(Boolean).join(" · ") || summary}
            </p>
          </div>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10.5px] uppercase tracking-wide text-muted">
              <th className="py-1 text-left font-semibold">Ability</th>
              <th className="w-14 font-semibold">Score</th>
              <th className="w-12 font-semibold">Mod</th>
              <th className="w-14 text-right font-semibold">Save</th>
            </tr>
          </thead>
          <tbody>
            {ABILITIES.map((a) => (
              <tr key={a.key} className="border-t border-border">
                <td className="py-1">{a.name}</td>
                <td className="py-1 text-center">
                  <input
                    className={`${small} w-12 px-1 text-center`}
                    inputMode="numeric"
                    aria-label={`${a.name} score`}
                    value={String(s.scores[a.key])}
                    onChange={(e) => up({ scores: { ...s.scores, [a.key]: Math.min(30, Math.max(1, toInt(e.target.value, 10))) } })}
                  />
                </td>
                <td className="py-1 text-center">
                  <span className={`inline-block min-w-10 rounded-md border-[1.5px] border-accent px-1 text-lg ${num}`}>{signed(d.mods[a.key])}</span>
                </td>
                <td className="py-1">
                  <span className="flex items-center justify-end gap-1.5" title={d.saves[a.key].prof ? `Proficient (${cls?.name})` : "Not proficient"}>
                    <Dot prof={d.saves[a.key].prof ? 1 : 0} label="" />
                    <span className={num}>{signed(d.saves[a.key].bonus)}</span>
                  </span>
                  {s.set[`save_${a.key}`] !== undefined && (
                    <button
                      type="button"
                      className="block w-full text-right text-xs text-accent underline"
                      title="This save was typed by hand on the old sheet"
                      onClick={() => up({ set: { ...s.set, [`save_${a.key}`]: undefined } })}
                    >
                      Use {signed(derive({ ...s, set: { ...s.set, [`save_${a.key}`]: undefined } }).saves[a.key].bonus)}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-muted">
          Proficiency bonus <b className="text-text">{signed(d.pb)}</b>. Your background adds +2/+1 or +1/+1/+1 to scores; type the final scores.
        </p>
      </section>
      <details className={cardCls} open>
        <summary className="flex cursor-pointer items-center justify-between">
          <span className={h2}>Skills</span>
          {d.classSkills.n > 0 && (
            <span className="text-xs text-muted">
              {cls?.name}: {skillsChosen} of {d.classSkills.n} chosen
            </span>
          )}
        </summary>
        <ul className="mt-2 flex flex-col text-sm">
          {d.skills.map((k) => {
            const can = d.classSkills.from.includes(k.name);
            return (
              <li key={k.name} className="flex items-center justify-between gap-2 py-0.5">
                <span className="flex min-w-0 items-center gap-2">
                  <Dot
                    prof={k.prof}
                    label={`${k.name}: ${k.prof === 2 ? "expertise" : k.prof ? "proficient" : "not proficient"}. Tap to change.`}
                    onClick={() => cycleSkill(k.name)}
                  />
                  <span className={`truncate ${can && !k.prof ? "underline decoration-dotted decoration-accent underline-offset-4" : ""}`} title={can ? `${cls?.name} can pick this` : undefined}>
                    {k.name}
                  </span>
                  <span className="text-xs text-muted">{ABILITIES.find((a) => a.key === k.ability)!.label}</span>
                  {k.source && <span className={tag}>{k.source}</span>}
                </span>
                <b className={num}>{signed(k.bonus)}</b>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-muted">Tap a dot: proficient, then expertise, then off. Dotted names are ones your class can pick.</p>
      </details>
      <section className={cardCls} aria-label="Senses">
        <h2 className={h2}>Senses</h2>
        <ul className="flex flex-col gap-1 text-sm">
          <li className="flex justify-between">
            Passive Perception <b className={num}>{d.passive.perception}</b>
          </li>
          <li className="flex justify-between">
            Passive Insight <b className={num}>{d.passive.insight}</b>
          </li>
          <li className="flex justify-between">
            Passive Investigation <b className={num}>{d.passive.investigation}</b>
          </li>
          {d.darkvision > 0 && (
            <li className="flex justify-between">
              Darkvision <b>{d.darkvision} ft</b>
            </li>
          )}
        </ul>
      </section>
    </div>
  );

  const build = (
    <Card title="Build" right={<span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold">D&amp;D 5e (2024)</span>}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          Species
          <select className={select} aria-label="Species" value={sp?.id ?? ""} onChange={(e) => up({ species: e.target.value, sub: "", size: "" })}>
            <option value="">Pick…</option>
            {SPECIES.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        {sp && sp.sub.length > 0 && (
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Lineage
            <select className={select} aria-label="Lineage" value={s.sub} onChange={(e) => up({ sub: e.target.value })}>
              <option value="">Pick…</option>
              {sp.sub.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {sp && sp.sizes.length > 1 && (
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Size
            <select className={select} aria-label="Size" value={s.size || sp.sizes[0]} onChange={(e) => up({ size: e.target.value })}>
              {sp.sizes.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          Class
          <select className={select} aria-label="Class" value={cls?.id ?? ""} onChange={(e) => up({ cls: e.target.value, subclass: "" })}>
            <option value="">Pick…</option>
            {CLASSES.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          Level
          <select className={select} aria-label="Level" value={s.level} onChange={(e) => up({ level: Number(e.target.value) })}>
            {Array.from({ length: 20 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
        {cls && s.level >= 3 && (
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Subclass
            <select className={select} aria-label="Subclass" value={s.subclass} onChange={(e) => up({ subclass: e.target.value })}>
              <option value="">Pick…</option>
              {cls.subclasses.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          Background
          <select className={select} aria-label="Background" value={s.background} onChange={(e) => up({ background: e.target.value })}>
            <option value="">Pick…</option>
            {BACKGROUNDS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          Alignment
          <select className={select} aria-label="Alignment" value={s.alignment} onChange={(e) => up({ alignment: e.target.value })}>
            <option value="">—</option>
            {ALIGNMENTS.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="rounded-md border-l-[3px] border-accent bg-accent-soft px-3 py-2 text-sm">
        Numbers fill in from the rules: species, class, level, background and scores. Type in a box below to set a number by hand.
      </p>
    </Card>
  );

  const hpCur = d.hp;
  const combat = (
    <Card id="combat" title="Combat">
      <div className="flex flex-wrap items-stretch gap-2.5">
        <div className="flex items-center gap-2 rounded-lg border border-border bg-surface px-2.5 py-1.5">
          <button type="button" className={`${buttonQuiet} size-9 min-h-9 px-0 sm:min-h-9`} aria-label="Lose 1 hit point" onClick={() => up({ hp: hpCur - 1 })}>
            −
          </button>
          <div className="flex flex-col items-center">
            <span className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">Hit points</span>
            <span className="flex items-baseline gap-1">
              <input
                className={`w-12 bg-transparent text-center text-2xl ${num}`}
                inputMode="numeric"
                aria-label="Current hit points"
                value={String(hpCur)}
                onChange={(e) => up({ hp: toInt(e.target.value, hpCur) })}
              />
              <span className="text-muted">/ {d.hpMax}</span>
            </span>
            <label className="flex items-center gap-1 text-[11px] text-muted">
              Temp
              <input className="w-9 rounded border border-border bg-surface text-center text-base sm:text-xs" inputMode="numeric" aria-label="Temporary hit points" value={String(s.temp)} onChange={(e) => up({ temp: Math.max(0, toInt(e.target.value)) })} />
            </label>
          </div>
          <button type="button" className={`${buttonQuiet} size-9 min-h-9 px-0 sm:min-h-9`} aria-label="Heal 1 hit point" onClick={() => up({ hp: Math.min(d.hpMax, hpCur + 1) })}>
            +
          </button>
        </div>
        <Vital label="AC" value={d.ac} sub={d.acFrom} />
        <Vital label="Initiative" value={signed(d.init)} sub={d.hints.init} />
        <Vital label="Speed" value={d.speed} sub={`ft · ${d.size}`} />
        <Vital label="Prof." value={signed(d.pb)} sub="bonus" />
        <Vital
          label="Inspiration"
          value={
            <button type="button" aria-pressed={s.inspiration} aria-label="Heroic Inspiration" onClick={() => up({ inspiration: !s.inspiration })} className="grid size-8 place-items-center">
              <span className={`size-4 rounded-full border-2 ${s.inspiration ? "border-accent bg-accent" : "border-muted"}`} />
            </button>
          }
          sub="Heroic"
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <span className="flex items-center gap-2">
          <b>Hit dice</b> {s.level}d{d.hitDie}
          <span className="text-muted">({s.level - s.hitDiceUsed} left)</span>
          <button type="button" className="rounded border border-border px-1.5 text-xs" onClick={() => up({ hitDiceUsed: Math.min(s.level, s.hitDiceUsed + 1) })}>
            Spend
          </button>
          {s.hitDiceUsed > 0 && (
            <button type="button" className="text-xs text-accent underline" onClick={() => up({ hitDiceUsed: 0 })}>
              Long rest
            </button>
          )}
        </span>
        <span className="flex items-center gap-1.5" role="group" aria-label="Death saves">
          <b>Death saves</b>
          <span className="text-muted">✓</span>
          {[1, 2, 3].map((n) => (
            <input key={`ok${n}`} type="checkbox" aria-label={`Success ${n}`} className="size-4 accent-[var(--accent)]" checked={s.death.ok >= n} onChange={() => up({ death: { ...s.death, ok: s.death.ok >= n ? n - 1 : n } })} />
          ))}
          <span className="ml-1 text-muted">✕</span>
          {[1, 2, 3].map((n) => (
            <input key={`f${n}`} type="checkbox" aria-label={`Failure ${n}`} className="size-4 accent-[var(--bad)]" checked={s.death.fail >= n} onChange={() => up({ death: { ...s.death, fail: s.death.fail >= n ? n - 1 : n } })} />
          ))}
        </span>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <details className="relative">
          <summary className={`${small} flex cursor-pointer items-center gap-1.5 list-none`}>
            <span className="text-[11px] font-semibold uppercase text-muted">Conditions</span>
            {s.conditions.length ? s.conditions.join(", ") : "None"}
          </summary>
          <div className="absolute z-20 mt-1 grid w-64 grid-cols-2 gap-1 rounded-lg border border-border bg-surface p-2 shadow-lg">
            {CONDITIONS.map((c) => (
              <label key={c} className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" checked={s.conditions.includes(c)} onChange={() => up({ conditions: s.conditions.includes(c) ? s.conditions.filter((x) => x !== c) : [...s.conditions, c] })} />
                {c}
              </label>
            ))}
          </div>
        </details>
        <label className="flex items-center gap-1.5 text-sm">
          <span className="text-[11px] font-semibold uppercase text-muted">Exhaustion</span>
          <select className={small} aria-label="Exhaustion" value={s.exhaustion} onChange={(e) => up({ exhaustion: Number(e.target.value) })}>
            {[0, 1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {s.exhaustion > 0 && <span className="text-xs text-muted">−{s.exhaustion * 2} to d20 tests, speed −{s.exhaustion * 5} ft</span>}
      </div>
      <div className="flex flex-wrap items-end gap-3 border-t border-border pt-3">
        <label className="flex flex-col gap-0.5 text-xs text-muted">
          Armor
          <select className={small} aria-label="Armor" value={s.armor} onChange={(e) => up({ armor: e.target.value })}>
            <option value="">None</option>
            {ARMOR.filter((a) => a.kind !== "shield").map((a) => (
              <option key={a.name} value={a.name}>
                {a.name} ({a.kind})
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 pb-2 text-sm">
          <input type="checkbox" checked={s.shield} onChange={(e) => up({ shield: e.target.checked })} /> Shield
        </label>
        <SetBox label="AC" value={derive({ ...s, set: { ...s.set, ac: undefined } }).ac} set={s.set.ac} onSet={(v) => up({ set: { ...s.set, ac: v } })} />
        <SetBox label="Max HP" value={derive({ ...s, set: { ...s.set, hp_max: undefined } }).hpMax} set={s.set.hp_max} onSet={(v) => up({ set: { ...s.set, hp_max: v } })} />
        <SetBox label="Initiative" value={derive({ ...s, set: { ...s.set, init: undefined } }).init} set={s.set.init} onSet={(v) => up({ set: { ...s.set, init: v } })} />
        <SetBox label="Speed" value={derive({ ...s, set: { ...s.set, speed: undefined } }).speed} set={s.set.speed} onSet={(v) => up({ set: { ...s.set, speed: v } })} />
        <SetBox label="Passive Perception" value={derive({ ...s, set: { ...s.set, passive: undefined } }).passive.perception} set={s.set.passive} onSet={(v) => up({ set: { ...s.set, passive: v } })} />
      </div>
    </Card>
  );

  const attacks = (
    <Card
      id="attacks"
      title="Attacks"
      right={
        <span className="flex gap-2">
          <select className={small} value="" aria-label="Add a weapon" onChange={(e) => e.target.value && addWeapon(e.target.value)}>
            <option value="">Add weapon…</option>
            <optgroup label="Simple">
              {WEAPONS.filter((w) => w.kind === "simple").map((w) => (
                <option key={w.name}>{w.name}</option>
              ))}
            </optgroup>
            <optgroup label="Martial">
              {WEAPONS.filter((w) => w.kind === "martial").map((w) => (
                <option key={w.name}>{w.name}</option>
              ))}
            </optgroup>
          </select>
          <button
            type="button"
            className={`${buttonQuiet} min-h-9 px-2.5 sm:min-h-9`}
            onClick={() => {
              up({ attacks: [...s.attacks, { name: "", ability: d.spell ? "spell" : "str", prof: true, dice: "", type: "", range: "", notes: "" }] });
              setEditAttack(s.attacks.length);
            }}
          >
            Other
          </button>
        </span>
      }
    >
      {d.attacks.length === 0 ? (
        <p className="text-sm text-muted">Add a weapon from the list, or Other for a spell attack or anything else.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[10.5px] uppercase tracking-wide text-muted">
              <th className="py-1 font-semibold">Attack</th>
              <th className="py-1 font-semibold">Hit</th>
              <th className="py-1 font-semibold">Damage</th>
              <th className="py-1 font-semibold">
                <span className="sr-only">Edit</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {d.attacks.map((a, i) => (
              <tr key={i} className="border-t border-border align-top">
                <td className="py-1.5 pr-2">
                  {editAttack === i ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      <input className={`${small} col-span-2`} placeholder="Name" aria-label="Attack name" value={a.name} onChange={(e) => setAttack(i, { name: e.target.value })} />
                      <select className={small} aria-label="Ability" value={a.ability} onChange={(e) => setAttack(i, { ability: e.target.value as Attack["ability"] })}>
                        {ABILITIES.map((x) => (
                          <option key={x.key} value={x.key}>
                            {x.label}
                          </option>
                        ))}
                        <option value="spell">Spell ({d.spell?.ability.toUpperCase() ?? "—"})</option>
                      </select>
                      <label className="flex items-center gap-1.5 text-xs">
                        <input type="checkbox" checked={a.prof} onChange={(e) => setAttack(i, { prof: e.target.checked })} /> Proficient
                      </label>
                      <input className={small} placeholder="1d8" aria-label="Damage dice" value={a.dice} onChange={(e) => setAttack(i, { dice: e.target.value })} />
                      <input className={small} placeholder="slashing" aria-label="Damage type" value={a.type} onChange={(e) => setAttack(i, { type: e.target.value })} />
                      <input className={small} placeholder="Range" aria-label="Range" value={a.range} onChange={(e) => setAttack(i, { range: e.target.value })} />
                      <input className={small} placeholder="Notes" aria-label="Notes" value={a.notes} onChange={(e) => setAttack(i, { notes: e.target.value })} />
                    </div>
                  ) : (
                    <>
                      <b>{a.name || "Unnamed"}</b>
                      <span className="block text-xs text-muted">{[a.range, a.notes].filter(Boolean).join(" · ")}</span>
                    </>
                  )}
                </td>
                <td className={`py-1.5 pr-2 ${num}`}>{signed(a.bonus)}</td>
                <td className="py-1.5 pr-2">{a.damage}</td>
                <td className="py-1.5 text-right whitespace-nowrap">
                  <button type="button" className="text-xs text-accent underline" onClick={() => setEditAttack(editAttack === i ? null : i)}>
                    {editAttack === i ? "Done" : "Edit"}
                  </button>
                  {editAttack === i && (
                    <button
                      type="button"
                      className="ml-2 text-xs text-muted underline"
                      onClick={() => {
                        up({ attacks: s.attacks.filter((_, j) => j !== i) });
                        setEditAttack(null);
                      }}
                    >
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );

  const spells = (
    <Card id="spells" title="Spells">
      {d.spell ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span>
            <span className="text-muted">Casts with</span> <b>{d.spell.ability.toUpperCase()}</b>
          </span>
          <span>
            <span className="text-muted">Save DC</span> <b className={num}>{d.spell.dc}</b>
          </span>
          <span>
            <span className="text-muted">Spell attack</span> <b className={num}>{signed(d.spell.attack)}</b>
          </span>
          {(d.cantrips > 0 || d.prepared > 0) && (
            <span className="text-muted">
              {cls?.name} {s.level}: {d.cantrips} cantrips, {d.prepared} prepared
            </span>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted">{cls ? `${cls.name}s don't cast spells from their class.` : "Pick a class to see spell numbers."} Species and feats can still give spells.</p>
      )}
      {slotLevels.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm" role="group" aria-label="Spell slots">
          <span className="text-muted">{d.pact ? "Pact slots (back on a short rest)" : "Slots"}</span>
          {slotLevels.map(({ level, n }) => (
            <span key={level} className="flex items-center gap-1.5">
              <span className="text-xs text-muted">Lv {level}</span>
              {Array.from({ length: n }, (_, k) => {
                const used = (s.slotsUsed[level - 1] ?? 0) > k;
                return (
                  <button
                    key={k}
                    type="button"
                    aria-label={`Level ${level} slot ${k + 1}${used ? " used" : ""}`}
                    aria-pressed={used}
                    className={`size-4 rounded border-[1.5px] border-accent ${used ? "bg-accent" : ""}`}
                    onClick={() => {
                      const next = Array.from({ length: 9 }, (_, j) => s.slotsUsed[j] ?? 0);
                      next[level - 1] = used ? k : k + 1;
                      up({ slotsUsed: next });
                    }}
                  />
                );
              })}
            </span>
          ))}
        </div>
      )}
      {spellLevels.map((lv) => (
        <div key={lv}>
          <h3 className={h3}>{lv === 0 ? "Cantrips" : `Level ${lv}`}</h3>
          <ul className="mt-1 flex flex-col gap-1 text-sm">
            {spellRows
              .filter((x) => x.level === lv)
              .map((x) => {
                const info = SPELLS.find((y) => y.name === x.name);
                return (
                  <li key={`${x.name}-${x.source}`} className="flex items-center justify-between gap-2">
                    <span className="min-w-0">
                      {x.name}
                      {info && (
                        <span className="ml-1.5 text-xs text-muted">
                          {info.time.split(",")[0]} · {info.range}
                          {info.conc ? " · C" : ""}
                          {info.ritual ? " · R" : ""}
                        </span>
                      )}
                    </span>
                    <span className="flex items-center gap-2">
                      {x.source && <span className={tag}>{x.source}</span>}
                      {!x.auto && (
                        <button type="button" className="text-xs text-muted underline" aria-label={`Remove ${x.name}`} onClick={() => up({ spells: s.spells.filter((y) => y.name !== x.name) })}>
                          Remove
                        </button>
                      )}
                    </span>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
      <div className="flex gap-2">
        <input
          className={`${input} flex-1`}
          list="sheet-spell-list"
          placeholder={cls ? `Add a spell (${cls.name} spells first)` : "Add a spell"}
          aria-label="Add a spell"
          value={spellPick}
          onChange={(e) => setSpellPick(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addSpell(spellPick);
            }
          }}
        />
        <button type="button" className={buttonQuiet} disabled={!spellPick.trim()} onClick={() => addSpell(spellPick)}>
          Add
        </button>
        <datalist id="sheet-spell-list">
          {[...SPELLS.filter((x) => classSpellNames.has(x.name)), ...SPELLS.filter((x) => !classSpellNames.has(x.name))].map((x) => (
            <option key={x.name} value={x.name}>
              {x.level ? `Level ${x.level}` : "Cantrip"}
            </option>
          ))}
        </datalist>
      </div>
    </Card>
  );

  const features = (
    <Card
      id="features"
      title="Features and traits"
      right={
        <select className={small} aria-label="Add a feat" value={featPick} onChange={(e) => (setFeatPick(e.target.value), addFeat(e.target.value))}>
          <option value="">Add feat…</option>
          {["origin", "general", "fighting-style", "epic-boon"].map((t) => (
            <optgroup key={t} label={t.replace("-", " ")}>
              {FEATS.filter((f) => f.type === t).map((f) => (
                <option key={f.name}>{f.name}</option>
              ))}
            </optgroup>
          ))}
        </select>
      }
    >
      {d.features.length === 0 && <p className="text-sm text-muted">Pick a species, class and background above to see their features.</p>}
      {d.features.map((g) => (
        <div key={g.group}>
          <h3 className={h3}>{g.group}</h3>
          <ul className="mt-1 flex flex-col gap-1.5 text-sm leading-snug">
            {g.items.map((f) => (
              <li key={f.name}>
                <b className="font-semibold">{f.name}.</b> <span className="text-muted">{f.text}</span>
                {g.group === "Feats" && (
                  <button type="button" className="ml-2 text-xs text-muted underline" onClick={() => up({ feats: s.feats.filter((x) => x.name !== f.name) })}>
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <details>
        <summary className="cursor-pointer text-sm text-accent">Add your own note (a magic item power, a boon…)</summary>
        <OwnNote onAdd={(n) => up({ extraFeatures: [...s.extraFeatures, n] })} />
      </details>
    </Card>
  );

  const gear = (
    <Card id="gear" title="Equipment">
      <ul className="flex flex-col gap-1.5">
        {s.gear.map((g, i) => (
          <li key={i} className="flex items-center gap-2">
            <input className={`${small} w-14 text-center`} inputMode="numeric" aria-label={`How many ${g.name}`} value={String(g.qty)} onChange={(e) => up({ gear: s.gear.map((x, j) => (j === i ? { ...x, qty: Math.max(0, toInt(e.target.value, 1)) } : x)) })} />
            <input className={`${small} min-w-0 flex-1`} aria-label="Item" value={g.name} onChange={(e) => up({ gear: s.gear.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
            <input className={`${small} hidden w-28 sm:block`} aria-label="Note" placeholder="Note" value={g.note} onChange={(e) => up({ gear: s.gear.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)) })} />
            <button type="button" className="text-xs text-muted underline" aria-label={`Remove ${g.name}`} onClick={() => up({ gear: s.gear.filter((_, j) => j !== i) })}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className={`${buttonQuiet} self-start`} onClick={() => up({ gear: [...s.gear, { name: "", qty: 1, note: "" }] })}>
        Add item
      </button>
      <div className="grid grid-cols-5 gap-2" role="group" aria-label="Coins">
        {(["cp", "sp", "ep", "gp", "pp"] as const).map((c) => (
          <label key={c} className="flex flex-col items-center gap-0.5 text-[10.5px] font-semibold uppercase text-muted">
            {c}
            <input className={`${small} w-full text-center`} inputMode="numeric" value={String(s.coins[c])} onChange={(e) => up({ coins: { ...s.coins, [c]: Math.max(0, toInt(e.target.value)) } })} />
          </label>
        ))}
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted">Attuned items ({s.attuned.filter(Boolean).length} of 3)</span>
        <div className="grid gap-1.5 sm:grid-cols-3">
          {[0, 1, 2].map((k) => (
            <input
              key={k}
              className={small}
              aria-label={`Attuned item ${k + 1}`}
              value={s.attuned[k] ?? ""}
              onChange={(e) => {
                const next = [0, 1, 2].map((j) => s.attuned[j] ?? "");
                next[k] = e.target.value;
                up({ attuned: next });
              }}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2 border-t border-border pt-3 text-sm">
        <h3 className={h3}>Proficiencies</h3>
        <p>
          <span className="text-muted">From the rules:</span> {d.profs.join(", ") || "pick a class"}
        </p>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Languages
          <input className={input} value={s.languages} placeholder="Common, …" onChange={(e) => up({ languages: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Other proficiencies
          <input className={input} value={s.otherProfs} placeholder="Tools, instruments, vehicles…" onChange={(e) => up({ otherProfs: e.target.value })} />
        </label>
      </div>
    </Card>
  );

  const who = (
    <Card id="story" title="Who they are">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium">
          What they want most right now
          <input name="want" defaultValue={story.want} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          What they fear
          <input name="fear" defaultValue={story.fear} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium sm:col-span-2">
          Voice tip
          <input name="voice" defaultValue={story.voice} placeholder="Talks fast, says “honestly” a lot" className={input} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium sm:col-span-2">
          Backstory
          <textarea name="backstory" defaultValue={story.backstory} rows={4} className={`${input} py-2`} />
        </label>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-accent">Pictures and links</summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Face picture link
            <input name="portrait_url" type="url" defaultValue={links.portrait_url} placeholder="https://…" className={input} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Full picture link
            <input name="art_url" type="url" defaultValue={links.art_url} placeholder="https://…" className={input} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            D&amp;D Beyond link
            <input name="ddb_url" type="url" defaultValue={links.ddb_url} placeholder="https://www.dndbeyond.com/characters/…" className={input} />
          </label>
        </div>
      </details>
    </Card>
  );

  return (
    <div className="flex flex-col gap-4">
      <input type="hidden" name="sheet5e" value={JSON.stringify(s)} />
      <div className="grid gap-4 lg:grid-cols-[18.5rem_minmax(0,1fr)] lg:items-start">
        {rail}
        <div className="flex min-w-0 flex-col gap-4">
          {build}
          <nav aria-label="Sheet sections" className="hidden flex-wrap gap-2 lg:flex">
            {SECTIONS.map(([k, label]) => (
              <a key={k} href={`#sheet-${k}`} className={`${buttonQuiet} min-h-9 sm:min-h-8`}>
                {label}
              </a>
            ))}
          </nav>
          <label className="flex items-center gap-2 text-sm lg:hidden">
            <span className="text-[11px] font-semibold uppercase text-muted">Jump to</span>
            <select className={select} defaultValue="" onChange={(e) => e.target.value && document.getElementById(`sheet-${e.target.value}`)?.scrollIntoView({ behavior: "smooth" })}>
              <option value="">Pick a section…</option>
              {SECTIONS.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {combat}
          <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
            {attacks}
            {spells}
          </div>
          <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
            {features}
            {gear}
          </div>
          {who}
          <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 flex items-center gap-3 rounded-lg border border-border bg-surface/95 p-2 backdrop-blur sm:bottom-2">
            <button className={button}>Save character</button>
            <span className="text-xs text-muted">The party strip and initiative use AC, HP, initiative and Perception from here.</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function OwnNote({ onAdd }: { onAdd: (n: { name: string; text: string }) => void }) {
  const [n, setN] = useState("");
  const [t, setT] = useState("");
  return (
    <div className="mt-2 flex flex-col gap-2">
      <input className={input} placeholder="Name" aria-label="Note name" value={n} onChange={(e) => setN(e.target.value)} />
      <input className={input} placeholder="What it does" aria-label="What it does" value={t} onChange={(e) => setT(e.target.value)} />
      <button
        type="button"
        className={`${buttonQuiet} self-start`}
        disabled={!n.trim()}
        onClick={() => {
          onAdd({ name: n.trim(), text: t.trim() });
          setN("");
          setT("");
        }}
      >
        Add note
      </button>
    </div>
  );
}

