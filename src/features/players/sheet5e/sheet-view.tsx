"use client";

// The character sheet, laid out like D&D Beyond's (Carter, Dec 10): the sheet in the middle with
// Actions always showing, and what D&D Beyond hides behind tabs in the side columns. Left: wiki
// search, Inventory, Quick notes. Right: Features & traits / Background. HP, inspiration,
// conditions, uses, slots and notes change here and save a moment later (sheet5e/live.tsx).
// Picking species, class, scores and gear is the Build page (the full editor).
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { input } from "@/components/ui/styles";
import type { TurnCard, TurnOption } from "../aids";
import { WikiSearch } from "../wiki-search";
import { ABILITIES, CONDITIONS, findBackground, findSpecies, signed, type Derived } from "./derive";
import { heal, limitedFeatures, slotRows, takeDamage, withSlot, type Limited } from "./limited";
import { RestPanel, useLive, type LiveProps } from "./live";
import type { TurnSpell } from "./turn5e";
import type { Sheet5e } from "./types";

type WikiRow = { id: string; name: string; type: string; summary: string; aliases: string[] };

export type SheetViewProps = {
  live: LiveProps;
  name: string;
  portrait?: string;
  turn: TurnCard;
  spells: TurnSpell[];
  story: { want: string; fear: string; voice: string; backstory: string };
  rows: WikiRow[];
  /** The Build page (full editor). */
  buildHref: string;
};

// ---- Small shared pieces --------------------------------------------------------------------

/** A D&D Beyond-style block: a framed box with its name in small caps along the bottom. */
function Block({ label, children, className = "", aria }: { label?: string; children: ReactNode; className?: string; aria?: string }) {
  return (
    <section aria-label={aria ?? label} className={`flex min-w-0 flex-col gap-2 rounded-xl border-[1.5px] border-border bg-surface p-3 ${className}`}>
      {children}
      {label && <p className="mt-auto pt-1 text-center text-[11px] font-bold tracking-[.08em] text-text uppercase">{label}</p>}
    </section>
  );
}

const small = "text-[10.5px] font-bold tracking-[.06em] text-muted uppercase";

function Dot({ on, double }: { on: boolean; double?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-2.5 shrink-0 rounded-full border-[1.5px]"
      style={{
        background: on ? "var(--accent)" : "transparent",
        borderColor: on ? "var(--accent)" : "var(--text-muted)",
        boxShadow: double ? "0 0 0 2px var(--surface), 0 0 0 3.5px var(--accent)" : undefined,
      }}
    />
  );
}

function Pill({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <b className={`min-w-9 rounded-full border border-border bg-surface-2 px-2 text-center tabular-nums ${className}`}>{children}</b>;
}

function Checks({ f, setUsed }: { f: Limited; setUsed: (f: Limited, used: number) => void }) {
  if (f.pool || f.max > 8)
    return (
      <span className="inline-flex items-center gap-1.5 text-sm">
        <button type="button" className="grid size-7 place-items-center rounded-md border border-border" aria-label={`Spend 1 ${f.name}`} disabled={f.used >= f.max} onClick={() => setUsed(f, f.used + 1)}>
          −
        </button>
        <b className="tabular-nums">{f.max - f.used}</b>
        <span className="text-muted">/ {f.max}</span>
        <button type="button" className="grid size-7 place-items-center rounded-md border border-border" aria-label={`Get 1 ${f.name} back`} disabled={f.used <= 0} onClick={() => setUsed(f, f.used - 1)}>
          +
        </button>
      </span>
    );
  return (
    <span className="inline-flex flex-wrap gap-1" role="group" aria-label={`${f.name} uses`}>
      {Array.from({ length: f.max }, (_, i) => (
        <input
          key={i}
          type="checkbox"
          className="size-4 cursor-pointer accent-[var(--accent)]"
          checked={i < f.used}
          aria-label={`${f.name} use ${i + 1} spent`}
          onChange={(e) => setUsed(f, e.target.checked ? i + 1 : i)}
        />
      ))}
    </span>
  );
}

const resetWord = (f: Limited) => (f.reset === "short" || f.shortBack === "all" ? "Short rest" : "Long rest");

// ---- The page -------------------------------------------------------------------------------

export function SheetView(p: SheetViewProps) {
  const { sheet, d, update, status } = useLive(p.live);
  const [rest, setRest] = useState<"short" | "long" | null>(null);
  if (!sheet || !d) return null;
  const limited = limitedFeatures(sheet, d);
  const setUsed = (f: Limited, used: number) => update({ ...sheet, uses: { ...sheet.uses, [f.key]: Math.max(0, Math.min(f.max, used)) } });
  const sp = findSpecies(sheet.species);
  const sub = sp?.sub.find((x) => x.id === sheet.sub || x.name === sheet.sub);
  const subclass = d.cls?.subclasses.find((x) => x.id === sheet.subclass || x.name === sheet.subclass);
  const who = [sp ? (sub ? `${sp.name} (${sub.name})` : sp.name) : "", d.cls ? `${d.cls.name} ${sheet.level}` : "", subclass?.name].filter(Boolean).join(" · ");
  const side = "@min-[700px]/sheet:col-start-2 @min-[1380px]/sheet:col-start-1";

  return (
    <div className="@container/sheet">
      <h1 className="sr-only">{p.name}&apos;s character sheet</h1>
      <div className="grid items-start gap-3 @min-[700px]/sheet:grid-cols-2 @min-[1000px]/sheet:grid-cols-[minmax(0,1fr)_270px] @min-[1000px]/sheet:grid-rows-[auto_auto_auto_auto_1fr] @min-[1380px]/sheet:grid-cols-[260px_minmax(0,1fr)_300px] @min-[1380px]/sheet:grid-rows-[auto_auto_auto_1fr]">
        {/* Wiki search: top of the left column (top of the right one when there's only one). */}
        <div className="@min-[700px]/sheet:col-span-2 @min-[1000px]/sheet:col-span-1 @min-[1000px]/sheet:col-start-2 @min-[1000px]/sheet:row-start-1 @min-[1380px]/sheet:col-start-1">
          <WikiSearch campaignId={p.live.campaignId ?? ""} rows={p.rows} />
        </div>

        {/* The sheet itself. */}
        <div className="flex min-w-0 flex-col gap-3 @min-[700px]/sheet:col-span-2 @min-[1000px]/sheet:col-span-1 @min-[1000px]/sheet:col-start-1 @min-[1000px]/sheet:row-span-5 @min-[1000px]/sheet:row-start-1 @min-[1380px]/sheet:col-start-2 @min-[1380px]/sheet:row-span-4">
          <Center {...p} sheet={sheet} d={d} update={update} status={status} limited={limited} setUsed={setUsed} who={who} rest={rest} setRest={setRest} />
        </div>

        <div className="@min-[700px]/sheet:row-span-2 @min-[1000px]/sheet:row-span-1 @min-[1000px]/sheet:col-start-2 @min-[1000px]/sheet:row-start-2 @min-[1380px]/sheet:col-start-3 @min-[1380px]/sheet:row-span-4 @min-[1380px]/sheet:row-start-1">
          <FeaturesBlock sheet={sheet} d={d} story={p.story} />
        </div>
        <div className={`${side} @min-[1000px]/sheet:row-start-3 @min-[1380px]/sheet:row-start-2`}>
          <InventoryBlock sheet={sheet} buildHref={p.buildHref} />
        </div>
        <div className={`${side} @min-[1000px]/sheet:row-start-4 @min-[1380px]/sheet:row-start-3`}>
          <NotesBlock sheet={sheet} update={update} status={status} />
        </div>
      </div>
    </div>
  );
}

type CenterProps = SheetViewProps & {
  sheet: Sheet5e;
  d: Derived;
  update: (s: Sheet5e) => void;
  status: string;
  limited: Limited[];
  setUsed: (f: Limited, used: number) => void;
  who: string;
  rest: "short" | "long" | null;
  setRest: (r: "short" | "long" | null) => void;
};

function Center(p: CenterProps) {
  const { sheet, d, update } = p;
  const restBtn = (r: "short" | "long", label: string) => (
    <button
      type="button"
      aria-expanded={p.rest === r}
      onClick={() => p.setRest(p.rest === r ? null : r)}
      className="inline-flex min-h-10 items-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-2"
      style={p.rest === r ? { background: "var(--accent-soft)" } : undefined}
    >
      {label}
    </button>
  );
  return (
    <div className="@container/c flex flex-col gap-3">
      {/* Header: who, then rests and Build. */}
      <section aria-label="Character" className="flex flex-wrap items-center gap-3 rounded-xl border-[1.5px] border-border bg-surface p-3">
        {p.portrait ? (
          // eslint-disable-next-line @next/next/no-img-element -- player-supplied URL, any host
          <img src={p.portrait} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
        ) : (
          <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-accent-soft font-serif text-2xl font-semibold" aria-hidden="true">
            {p.name.slice(0, 1)}
          </span>
        )}
        <div className="min-w-0">
          <p className="font-serif text-2xl leading-tight font-semibold">{p.name}</p>
          <p className="text-sm text-muted">{p.who || "Pick a species and class in Build"}</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted" aria-live="polite">
            {p.status}
          </span>
          {restBtn("short", "Short rest")}
          {restBtn("long", "Long rest")}
          <Link href={p.buildHref} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-2">
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 20h4L19 9l-4-4L4 16z" />
            </svg>
            Build
          </Link>
        </div>
        {p.rest && (
          <div className="basis-full">
            <RestPanel key={p.rest} kind={p.rest} sheet={sheet} d={d} limited={p.limited} update={update} onDone={() => p.setRest(null)} />
          </div>
        )}
      </section>

      <Strip sheet={sheet} d={d} update={update} />

      {/* Body: three columns like D&D Beyond; one column on phones with Initiative and AC first. */}
      <div className="flex flex-col gap-3 @min-[700px]/c:grid @min-[700px]/c:grid-cols-[168px_208px_minmax(0,1fr)] @min-[900px]/c:grid-cols-[200px_225px_minmax(0,1fr)] @min-[700px]/c:items-start">
        <div className="contents @min-[700px]/c:flex @min-[700px]/c:flex-col @min-[700px]/c:gap-3">
          <SavesBlock d={d} className="order-2" />
          <SensesBlock d={d} className="order-3" />
          <ProfsBlock sheet={sheet} d={d} className="order-5" />
        </div>
        <div className="contents @min-[700px]/c:flex @min-[700px]/c:flex-col @min-[700px]/c:gap-3">
          <SkillsBlock d={d} className="order-4" />
        </div>
        <div className="contents @min-[700px]/c:flex @min-[700px]/c:min-w-0 @min-[700px]/c:flex-col @min-[700px]/c:gap-3">
          <CombatBlock sheet={sheet} d={d} update={update} className="order-1" />
          <ActionsBlock {...p} className="order-6" />
        </div>
      </div>
    </div>
  );
}

// ---- Ability strip and HP ---------------------------------------------------------------------

function Strip({ sheet, d, update }: { sheet: Sheet5e; d: Derived; update: (s: Sheet5e) => void }) {
  const [amount, setAmount] = useState("");
  const n = Math.max(0, Math.min(999, Number.parseInt(amount, 10) || 0));
  const apply = (next: Sheet5e) => {
    update(next);
    setAmount("");
  };
  const vital = (label: string, value: ReactNode, sub: string) => (
    <div className="flex min-w-0 flex-col items-center justify-center rounded-xl border border-border bg-surface px-1 py-1.5 text-center">
      <span className={small}>{label}</span>
      <b className="text-[22px] leading-tight tabular-nums">{value}</b>
      <span className="text-[11px] text-muted">{sub}</span>
    </div>
  );
  return (
    <div className="grid grid-cols-3 gap-2 @min-[560px]/c:grid-cols-6 @min-[1000px]/c:grid-cols-[repeat(9,minmax(0,1fr))_minmax(230px,2.4fr)]">
      {ABILITIES.map((a) => (
        <div key={a.key} className="flex flex-col items-center rounded-xl border border-border bg-surface px-1 pt-1.5 pb-1 text-center" title={a.name}>
          <span className={small}>{a.name}</span>
          <b className="text-[26px] leading-tight tabular-nums">{signed(d.mods[a.key])}</b>
          <span className="rounded-full border border-border bg-surface-2 px-2 text-xs font-bold tabular-nums">{sheet.scores[a.key]}</span>
        </div>
      ))}
      {vital("Prof.", signed(d.pb), "bonus")}
      {vital("Speed", d.speed, "ft walking")}
      <button
        type="button"
        aria-pressed={sheet.inspiration}
        onClick={() => update({ ...sheet, inspiration: !sheet.inspiration })}
        title={sheet.inspiration ? "Heroic Inspiration: you have it (tap when spent)" : "Heroic Inspiration: tap when you get it"}
        className="flex min-w-0 flex-col items-center justify-center rounded-xl border border-border bg-surface px-1 py-1.5 text-center hover:bg-surface-2"
      >
        <span className={small}>Heroic</span>
        <span
          className="my-1 inline-block size-[18px] rounded-full border-2"
          style={{ borderColor: "var(--accent)", background: sheet.inspiration ? "var(--accent)" : "transparent" }}
          aria-hidden="true"
        />
        <span className="text-[11px] text-muted">Inspiration</span>
      </button>
      {/* HP: Heal / amount / Damage, then Current, Max, Temp. */}
      <section aria-label="Hit points" className="col-span-3 grid grid-cols-[auto_1fr] items-center gap-2.5 rounded-xl border border-border bg-surface px-2.5 py-2 @min-[1000px]/c:col-span-1">
        <div className="flex w-24 flex-col gap-1">
          <button type="button" disabled={!n} onClick={() => apply(heal(sheet, d, n))} className="rounded-md border border-border px-2 py-0.5 text-[11px] font-bold tracking-wide uppercase disabled:opacity-50" style={{ color: "var(--good)" }}>
            Heal
          </button>
          <input
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 3))}
            aria-label="Amount"
            placeholder="0"
            className="h-7 rounded-md border border-border bg-surface-2 text-center text-sm tabular-nums"
          />
          <button type="button" disabled={!n} onClick={() => apply(takeDamage(sheet, d, n))} className="rounded-md border border-border px-2 py-0.5 text-[11px] font-bold tracking-wide uppercase disabled:opacity-50" style={{ color: "var(--bad)" }}>
            Damage
          </button>
        </div>
        <div className="grid grid-cols-3 text-center">
          <div>
            <span className={small}>Current</span>
            <b className="block text-2xl leading-tight tabular-nums" aria-label={`${d.hp} of ${d.hpMax} hit points`}>
              {d.hp}
            </b>
          </div>
          <div>
            <span className={small}>Max</span>
            <b className="block text-2xl leading-tight tabular-nums">{d.hpMax}</b>
          </div>
          <label className="flex flex-col items-center">
            <span className={small}>Temp</span>
            <input
              inputMode="numeric"
              value={sheet.temp || ""}
              placeholder="–"
              onChange={(e) => update({ ...sheet, temp: Math.min(999, Number(e.target.value.replace(/\D/g, "")) || 0) })}
              aria-label="Temp HP"
              className="w-12 rounded-md bg-transparent text-center text-2xl leading-tight font-bold tabular-nums placeholder:text-muted focus:bg-surface-2"
            />
          </label>
        </div>
      </section>
    </div>
  );
}

// ---- Left-hand blocks of the body ---------------------------------------------------------------

function SavesBlock({ d, className }: { d: Derived; className: string }) {
  return (
    <Block label="Saving throws" className={className}>
      <ul className="grid grid-cols-2 gap-1.5 @min-[700px]/c:grid-cols-1 @min-[900px]/c:grid-cols-2">
        {ABILITIES.map((a) => (
          <li key={a.key} className="flex items-center justify-between gap-1 rounded-full border border-border py-0.5 pr-0.5 pl-2 text-xs font-semibold whitespace-nowrap">
            <span className="flex items-center gap-1.5">
              <Dot on={d.saves[a.key].prof} />
              {a.label}
            </span>
            <Pill>{signed(d.saves[a.key].bonus)}</Pill>
          </li>
        ))}
      </ul>
    </Block>
  );
}

function SensesBlock({ d, className }: { d: Derived; className: string }) {
  const rows: [number, string][] = [
    [d.passive.perception, "Passive Perception"],
    [d.passive.investigation, "Passive Investigation"],
    [d.passive.insight, "Passive Insight"],
  ];
  return (
    <Block label="Senses" className={className}>
      <ul className="flex flex-col gap-1.5">
        {rows.map(([v, t]) => (
          <li key={t} className="flex items-center gap-2 text-[12.5px] font-semibold">
            <Pill>{v}</Pill>
            {t}
          </li>
        ))}
      </ul>
      {d.darkvision > 0 && <p className="text-center text-xs text-muted">Darkvision {d.darkvision} ft.</p>}
    </Block>
  );
}

function ProfsBlock({ sheet, d, className }: { sheet: Sheet5e; d: Derived; className: string }) {
  const armor = d.profs.filter((x) => /armor|shield/i.test(x));
  const weapons = d.profs.filter((x) => /weapon/i.test(x));
  const tools = [...d.profs.filter((x) => !armor.includes(x) && !weapons.includes(x)), ...(sheet.otherProfs ? [sheet.otherProfs] : [])];
  const rows: [string, string][] = [
    ["Armor", armor.join(", ") || "None"],
    ["Weapons", weapons.join(", ") || "None"],
    ["Tools", tools.join(", ") || "None"],
    ["Languages", sheet.languages || "Common"],
  ];
  return (
    <Block label="Proficiencies & training" className={className}>
      <dl className="flex flex-col gap-1.5 text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className={small}>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Block>
  );
}

function SkillsBlock({ d, className }: { d: Derived; className: string }) {
  return (
    <Block label="Skills" className={`gap-0 ${className}`}>
      <table className="w-full text-[13px]">
        <thead>
          <tr className={small}>
            <th className="w-4 pb-1 text-left font-bold">
              <span className="sr-only">Proficient</span>P
            </th>
            <th className="w-9 pb-1 text-left font-bold">Mod</th>
            <th className="pb-1 text-left font-bold">Skill</th>
            <th className="pb-1 text-right font-bold">Bonus</th>
          </tr>
        </thead>
        <tbody>
          {d.skills.map((s) => (
            <tr key={s.name} className="border-t border-border" title={s.source || undefined}>
              <td className="py-1">
                <Dot on={s.prof > 0} double={s.prof === 2} />
                <span className="sr-only">{s.prof === 2 ? "Expertise" : s.prof ? "Proficient" : ""}</span>
              </td>
              <td className="py-1 text-[10.5px] font-bold text-muted uppercase">{s.ability}</td>
              <td className="py-1">{s.name}</td>
              <td className="py-1 text-right">
                <b className="inline-block min-w-9 rounded-md border border-border text-center tabular-nums">{signed(s.bonus)}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Block>
  );
}

// ---- Initiative, AC, defenses and conditions ----------------------------------------------------

function CombatBlock({ sheet, d, update, className }: { sheet: Sheet5e; d: Derived; update: (s: Sheet5e) => void; className: string }) {
  const resist = [...new Set(d.features.flatMap((g) => g.items).flatMap((f) => [...f.text.matchAll(/[Rr]esistance to (\w+) damage/g)].map((m) => m[1].toLowerCase())))];
  const diceLeft = Math.max(0, sheet.level - sheet.hitDiceUsed);
  const setDeath = (k: "ok" | "fail", n: number) => update({ ...sheet, death: { ...sheet.death, [k]: n } });
  return (
    <div className={`grid grid-cols-2 gap-2 @min-[900px]/c:grid-cols-[96px_96px_minmax(0,1fr)] ${className}`}>
      <Block label="Initiative" className="items-center justify-center gap-0">
        <b className="text-[28px] leading-tight tabular-nums">{signed(d.init)}</b>
      </Block>
      <Block label="Armor class" className="items-center justify-center gap-0">
        <b className="text-[28px] leading-tight tabular-nums">{d.ac}</b>
        <span className="text-[11px] text-muted">{d.acFrom}</span>
      </Block>
      <section aria-label="Defenses and conditions" className="col-span-2 flex min-w-0 flex-col gap-2 rounded-xl border-[1.5px] border-border bg-surface p-3 text-[13px] @min-[900px]/c:col-span-1">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className={small}>Defenses</p>
            <p>{resist.length ? `Resist ${resist.join(", ")}` : <span className="text-muted">None</span>}</p>
          </div>
          <div>
            <p className={small}>Conditions</p>
            <ul className="flex flex-wrap gap-1">
              {sheet.conditions.map((c) => (
                <li key={c}>
                  <button type="button" onClick={() => update({ ...sheet, conditions: sheet.conditions.filter((x) => x !== c) })} className="rounded-full bg-accent-soft px-2 text-xs font-semibold" aria-label={`Remove ${c}`}>
                    {c} ×
                  </button>
                </li>
              ))}
            </ul>
            <select
              value=""
              aria-label="Add a condition"
              onChange={(e) => e.target.value && update({ ...sheet, conditions: [...sheet.conditions, e.target.value] })}
              className="mt-0.5 max-w-full rounded-md border border-border bg-surface px-1 text-xs"
            >
              <option value="">Add…</option>
              {CONDITIONS.filter((c) => !sheet.conditions.includes(c)).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-2 text-xs">
          <span>
            <b>Hit dice</b> {diceLeft} of {sheet.level} d{d.hitDie}
          </span>
          <span className="inline-flex items-center gap-1">
            <b>Exhaustion</b>
            <button type="button" className="grid size-6 place-items-center rounded border border-border" aria-label="Less exhaustion" disabled={sheet.exhaustion <= 0} onClick={() => update({ ...sheet, exhaustion: sheet.exhaustion - 1 })}>
              −
            </button>
            <span className="w-3 text-center tabular-nums">{sheet.exhaustion}</span>
            <button type="button" className="grid size-6 place-items-center rounded border border-border" aria-label="More exhaustion" disabled={sheet.exhaustion >= 6} onClick={() => update({ ...sheet, exhaustion: sheet.exhaustion + 1 })}>
              +
            </button>
          </span>
          {d.hp === 0 && (
            <span className="inline-flex items-center gap-1" role="group" aria-label="Death saves">
              <b>Death saves</b>
              {(["ok", "fail"] as const).map((k) => (
                <span key={k} className="inline-flex items-center gap-0.5">
                  <span aria-hidden="true">{k === "ok" ? "✓" : "✕"}</span>
                  {[0, 1, 2].map((i) => (
                    <input key={i} type="checkbox" className="size-3.5 accent-[var(--accent)]" checked={i < sheet.death[k]} aria-label={`${k === "ok" ? "Success" : "Failure"} ${i + 1}`} onChange={(e) => setDeath(k, e.target.checked ? i + 1 : i)} />
                  ))}
                </span>
              ))}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}

// ---- Actions and Spells: the main block, always showing --------------------------------------

const FILTERS = ["All", "Attack", "Action", "Bonus action", "Reaction", "Other", "Limited use"] as const;
type Filter = (typeof FILTERS)[number];

function ActionsBlock(p: CenterProps & { className: string }) {
  const { sheet, d, update, turn, spells } = p;
  const [tab, setTab] = useState<"actions" | "spells">("actions");
  const [filter, setFilter] = useState<Filter>("All");
  const [open, setOpen] = useState("");
  const show = (f: Filter) => filter === "All" || filter === f;
  const weaponNames = new Set(d.attacks.map((a) => a.name.toLowerCase()));
  const attackSpells = spells.filter((s) => s.level === 0 && s.budget === "action" && (s.check || s.roll) && !weaponNames.has(s.name.toLowerCase()));
  const attackOpt = turn.action.find((o) => o.name === "Attack");
  const perAction = /twice/.test(attackOpt?.extra ?? "") ? 2 : Number(/attack (\d) times/.exec(attackOpt?.extra ?? "")?.[1] ?? 1);
  const byBudget = (b: TurnSpell["budget"]) => spells.filter((s) => s.budget === b && s.level > 0);
  const toggle = (k: string) => setOpen(open === k ? "" : k);
  const optList = (opts: TurnOption[], extraSpells: TurnSpell[] = []) => (
    <ul className="flex flex-col">
      {opts.map((o) => {
        const k = `o-${o.name}`;
        const f = o.use ? p.limited.find((x) => x.key === o.use) : undefined;
        return (
          <li key={o.name} className="border-t border-border first:border-t-0">
            <div className="flex min-h-9 items-center gap-2">
              <button type="button" aria-expanded={open === k} onClick={() => toggle(k)} className="flex min-w-0 flex-1 items-baseline gap-2 py-1 text-left text-sm hover:underline">
                <b className="shrink-0">{o.name}</b>
                {o.hint && <span className="truncate text-muted">{o.hint}</span>}
              </button>
              {f && <Checks f={f} setUsed={p.setUsed} />}
            </div>
            {open === k && (
              <div className="pb-2 text-[13px] leading-snug text-muted">
                <p>{o.what}</p>
                {o.rows?.map((r) => <p key={r} className="text-text">{r}</p>)}
                {o.extra && <p>{o.extra}</p>}
              </div>
            )}
          </li>
        );
      })}
      {extraSpells.map((s) => (
        <SpellRow key={s.name} s={s} open={open} toggle={toggle} limited={p.limited} setUsed={p.setUsed} />
      ))}
    </ul>
  );
  const heading = (t: string, right?: ReactNode) => (
    <div className="mt-1 flex items-baseline justify-between gap-2 text-[12.5px]">
      <b className="text-xs tracking-[.06em] text-accent uppercase">{t}</b>
      {right}
    </div>
  );
  return (
    <section aria-label="Actions" className={`flex min-w-0 flex-col gap-2.5 rounded-xl border-[1.5px] bg-surface p-3 ${p.className}`} style={{ borderColor: "color-mix(in oklab, var(--accent) 45%, var(--border))" }}>
      <div role="tablist" aria-label="Actions or spells" className="flex gap-4 border-b border-border">
        {(["actions", "spells"] as const)
          .filter((t) => t === "actions" || spells.length > 0)
          .map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className="-mb-px border-b-[2.5px] py-1.5 text-[12.5px] font-bold tracking-[.04em] uppercase" style={{ borderColor: tab === t ? "var(--accent)" : "transparent", color: tab === t ? "var(--accent)" : "var(--text-muted)" }}>
              {t === "actions" ? "Actions" : "Spells"}
            </button>
          ))}
      </div>

      {tab === "actions" ? (
        <>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Show">
            {FILTERS.map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className="rounded-md px-2 py-1 text-[11.5px] font-bold tracking-[.04em] uppercase" style={filter === f ? { background: "var(--accent)", color: "var(--accent-contrast, #fff)" } : { background: "var(--surface-2)", color: "var(--text-muted)" }}>
                {f}
              </button>
            ))}
          </div>

          {show("Attack") && (
            <div>
              {heading("Attacks", <span className="text-muted">Attacks per action: {perAction}</span>)}
              <table className="w-full text-[13px]">
                <thead>
                  <tr className={small}>
                    <th className="py-1 text-left font-bold">Attack</th>
                    <th className="py-1 text-left font-bold">Range</th>
                    <th className="py-1 text-center font-bold">Hit / DC</th>
                    <th className="py-1 text-center font-bold">Damage</th>
                    <th className="hidden py-1 text-left font-bold @min-[560px]/c:table-cell">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {d.attacks.map((a) => (
                    <tr key={a.name} className="border-t border-border">
                      <td className="py-1.5 pr-2">
                        <b>{a.name}</b>
                        <span className="block text-[11px] text-muted">{a.ability === "spell" ? "Spell attack" : /\d+\/\d+/.test(a.range) && !/thrown|^5\b/i.test(a.range) ? "Ranged weapon" : "Melee weapon"}</span>
                      </td>
                      <td className="py-1.5 pr-2 text-xs">{a.range || "5 ft"}</td>
                      <td className="py-1.5 text-center">
                        <b className="inline-block min-w-11 rounded-md border border-border py-0.5 tabular-nums">{signed(a.bonus)}</b>
                      </td>
                      <td className="py-1.5 text-center">
                        <b className="inline-block min-w-16 rounded-md border border-border px-1 py-0.5 tabular-nums">{a.damage}</b>
                      </td>
                      <td className="hidden py-1.5 pl-2 text-xs text-muted @min-[560px]/c:table-cell">{[a.type, a.notes].filter(Boolean).join(" · ")}</td>
                    </tr>
                  ))}
                  {attackSpells.map((s) => (
                    <tr key={s.name} className="border-t border-border">
                      <td className="py-1.5 pr-2">
                        <b>{s.name}</b>
                        <span className="block text-[11px] text-muted">Cantrip</span>
                      </td>
                      <td className="py-1.5 pr-2 text-xs">{s.range}</td>
                      <td className="py-1.5 text-center">
                        <b className="inline-block min-w-11 rounded-md border border-border px-1 py-0.5 tabular-nums">{s.check.replace(/ to hit$/, "").replace(/ save$/, "") || "–"}</b>
                      </td>
                      <td className="py-1.5 text-center">
                        <b className="inline-block min-w-16 rounded-md border border-border px-1 py-0.5 text-xs tabular-nums">{s.roll || "–"}</b>
                      </td>
                      <td className="hidden py-1.5 pl-2 text-xs text-muted @min-[560px]/c:table-cell">{s.area}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {d.attacks.length + attackSpells.length === 0 && <p className="text-sm text-muted">No weapons yet. Add them in Build.</p>}
            </div>
          )}
          {show("Action") && (
            <div>
              {heading("Actions in combat")}
              {optList(turn.action.filter((o) => o.name !== "Attack"))}
            </div>
          )}
          {show("Bonus action") && turn.bonus.filter((o) => !o.spells).length + byBudget("bonus").length > 0 && (
            <div>
              {heading("Bonus actions")}
              {optList(turn.bonus.filter((o) => !o.spells), byBudget("bonus"))}
            </div>
          )}
          {show("Reaction") && (
            <div>
              {heading("Reactions")}
              {optList(turn.reaction.filter((o) => !o.spells), byBudget("reaction"))}
            </div>
          )}
          {show("Other") && turn.free.length > 0 && (
            <div>
              {heading("Other")}
              {optList(turn.free)}
            </div>
          )}
          {show("Limited use") && p.limited.length > 0 && (
            <div>
              {heading("Limited use")}
              <ul className="flex flex-col">
                {p.limited.map((f) => (
                  <li key={f.key} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-1.5 text-sm first:border-t-0">
                    <span className="min-w-0">
                      <b>{f.name}</b> <span className="text-xs text-muted">· {resetWord(f)}</span>
                    </span>
                    <Checks f={f} setUsed={p.setUsed} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        <SpellsTab sheet={sheet} d={d} update={update} spells={spells} open={open} toggle={toggle} limited={p.limited} setUsed={p.setUsed} />
      )}
    </section>
  );
}

function SpellRow({ s, open, toggle, limited, setUsed }: { s: TurnSpell; open: string; toggle: (k: string) => void; limited: Limited[]; setUsed: (f: Limited, used: number) => void }) {
  const k = `s-${s.name}`;
  const free = s.freeKey ? limited.find((x) => x.key === s.freeKey) : undefined;
  return (
    <li className="border-t border-border first:border-t-0">
      <div className="flex min-h-9 items-center gap-2">
        <button type="button" aria-expanded={open === k} onClick={() => toggle(k)} className="flex min-w-0 flex-1 items-baseline gap-2 py-1 text-left text-sm hover:underline">
          <b className="shrink-0">{s.name}</b>
          <span className="truncate text-xs text-muted tabular-nums">{[s.range, s.check, s.roll].filter(Boolean).join(" · ")}</span>
        </button>
        {free && (
          <span className="flex items-center gap-1 text-xs text-muted">
            free <Checks f={free} setUsed={setUsed} />
          </span>
        )}
      </div>
      {open === k && (
        <div className="flex flex-col gap-1 pb-2 text-[13px] leading-snug">
          <p className="text-xs text-muted">{[s.time, s.components, s.duration, s.area, s.source].filter(Boolean).join(" · ")}</p>
          <p className="text-muted">{s.text}</p>
          {s.higher && <p className="text-muted">{s.higher}</p>}
        </div>
      )}
    </li>
  );
}

function SpellsTab({ sheet, d, update, spells, open, toggle, limited, setUsed }: { sheet: Sheet5e; d: Derived; update: (s: Sheet5e) => void; spells: TurnSpell[]; open: string; toggle: (k: string) => void; limited: Limited[]; setUsed: (f: Limited, used: number) => void }) {
  const rows = slotRows(sheet, d);
  const levels = [...new Set(spells.map((x) => x.level))].sort((a, b) => a - b);
  const toggleSlot = (level: number, i: number, used: number) => {
    update({ ...sheet, slotsUsed: withSlot(sheet.slotsUsed, level, used > i ? i : i + 1) });
  };
  return (
    <div className="flex flex-col gap-2.5">
      {d.spell && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span>
            <span className="text-xs text-muted">Casts with</span> <b className="uppercase">{d.spell.ability}</b>
          </span>
          <span>
            <span className="text-xs text-muted">Save DC</span> <b className="tabular-nums">{d.spell.dc}</b>
          </span>
          <span>
            <span className="text-xs text-muted">Spell attack</span> <b className="tabular-nums">{signed(d.spell.attack)}</b>
          </span>
        </div>
      )}
      {levels.map((lv) => {
        const r = rows.find((x) => x.level === lv);
        return (
          <div key={lv}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b className="text-xs tracking-[.06em] text-accent uppercase">{lv === 0 ? "Cantrips" : d.pact ? `Level ${lv} · Pact slots` : `Level ${lv}`}</b>
              {r && (
                <span className="flex items-center gap-1" role="group" aria-label={`Level ${lv} slots`}>
                  {Array.from({ length: r.max }, (_, i) => (
                    <button key={i} type="button" aria-label={`Level ${lv} slot ${i + 1}`} aria-pressed={i < r.used} title={i < r.used ? "Spent (tap to get it back)" : "Ready (tap to spend)"} onClick={() => toggleSlot(lv, i, r.used)} className="size-4 rounded border-[1.5px] border-accent" style={{ background: i < r.used ? "var(--accent)" : "transparent" }} />
                  ))}
                  <span className="ml-1 text-xs text-muted tabular-nums">{r.max - r.used} left</span>
                </span>
              )}
            </div>
            <ul className="flex flex-col">
              {spells
                .filter((x) => x.level === lv)
                .map((s) => (
                  <SpellRow key={s.name} s={s} open={open} toggle={toggle} limited={limited} setUsed={setUsed} />
                ))}
            </ul>
          </div>
        );
      })}
      {/* Slots with no spells of that level still show, so they can be ticked. */}
      {rows
        .filter((r) => !levels.includes(r.level))
        .map((r) => (
          <p key={r.level} className="text-xs text-muted">
            Level {r.level} slots: {r.max - r.used} of {r.max} left
          </p>
        ))}
    </div>
  );
}

// ---- Side columns --------------------------------------------------------------------------------

function FeaturesBlock({ sheet, d, story }: { sheet: Sheet5e; d: Derived; story: SheetViewProps["story"] }) {
  const [tab, setTab] = useState<"features" | "background">("features");
  const bg = findBackground(sheet.background);
  const hidden = /^(Size|Speed|Creature Type|Ability Score Increase|Languages|Proficiencies|Hit Points)$/i;
  const storyRows: [string, string][] = (
    [
      ["Background", bg ? `${bg.name}. Ability boosts ${bg.abilities.map((a) => a.toUpperCase()).join(", ")}; ${bg.feat}.` : ""],
      ["Alignment", sheet.alignment],
      ["Wants", story.want],
      ["Fears", story.fear],
      ["Voice", story.voice],
      ["Backstory", story.backstory],
    ] as [string, string][]
  ).filter(([, v]) => v);
  return (
    <section aria-label="Features and background" className="flex min-w-0 flex-col gap-2.5 rounded-xl border-[1.5px] border-border bg-surface p-3">
      <div role="tablist" aria-label="Features or background" className="flex gap-4 border-b border-border">
        {(["features", "background"] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className="-mb-px border-b-[2.5px] py-1.5 text-[12.5px] font-bold tracking-[.04em] uppercase" style={{ borderColor: tab === t ? "var(--accent)" : "transparent", color: tab === t ? "var(--accent)" : "var(--text-muted)" }}>
            {t === "features" ? "Features & traits" : "Background"}
          </button>
        ))}
      </div>
      {tab === "features" ? (
        d.features.length ? (
          d.features.map((g) => (
            <div key={g.group}>
              <p className="text-xs font-bold tracking-[.06em] text-accent uppercase">{g.group}</p>
              <ul className="flex flex-col">
                {g.items
                  .filter((f) => !hidden.test(f.name))
                  .map((f) => (
                    <li key={f.name} className="border-t border-border first:border-t-0">
                      <details className="group py-1">
                        <summary className="flex cursor-pointer list-none items-baseline justify-between gap-2 text-sm font-semibold">
                          {f.name}
                          <span className="text-muted transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true">
                            ›
                          </span>
                        </summary>
                        <p className="pt-0.5 text-[13px] leading-snug whitespace-pre-line text-muted">{f.text}</p>
                      </details>
                    </li>
                  ))}
              </ul>
            </div>
          ))
        ) : (
          <p className="text-sm text-muted">Pick a species and class in Build to fill these in.</p>
        )
      ) : storyRows.length ? (
        <dl className="flex flex-col gap-2 text-[13px]">
          {storyRows.map(([k, v]) => (
            <div key={k}>
              <dt className={small}>{k}</dt>
              <dd className="leading-snug whitespace-pre-line">{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-muted">Add a background and story in Build.</p>
      )}
    </section>
  );
}

function InventoryBlock({ sheet, buildHref }: { sheet: Sheet5e; buildHref: string }) {
  return (
    <section aria-label="Inventory" className="flex min-w-0 flex-col gap-2 rounded-xl border-[1.5px] border-border bg-surface p-3">
      <div className="flex items-baseline justify-between">
        <b className="text-xs tracking-[.06em] text-accent uppercase">Inventory</b>
        <Link href={`${buildHref}#gear`} className="text-xs text-muted hover:underline">
          Edit
        </Link>
      </div>
      {sheet.gear.length ? (
        <ul className="flex flex-col text-[13px]">
          {sheet.gear.map((g, i) => (
            <li key={`${g.name}-${i}`} className="flex justify-between gap-2 border-t border-border py-1 first:border-t-0">
              <span>
                {g.name}
                {g.qty > 1 && <span className="text-muted"> ×{g.qty}</span>}
              </span>
              {(g.equipped || g.note) && <span className="truncate rounded-full border border-border px-1.5 text-[10.5px] text-muted">{g.equipped ? "equipped" : g.note}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Nothing yet.</p>
      )}
      <dl className="grid grid-cols-5 gap-1.5">
        {(["cp", "sp", "ep", "gp", "pp"] as const).map((c) => (
          <div key={c} className="rounded-lg border border-border py-0.5 text-center">
            <dt className="text-[10px] font-semibold text-muted uppercase">{c}</dt>
            <dd className="font-bold tabular-nums">{sheet.coins[c]}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted">Attuned {sheet.attuned.filter(Boolean).length} of 3</p>
    </section>
  );
}

function NotesBlock({ sheet, update, status }: { sheet: Sheet5e; update: (s: Sheet5e) => void; status: string }) {
  return (
    <section aria-label="Quick notes" className="flex min-w-0 flex-col gap-2 rounded-xl border-[1.5px] border-border bg-surface p-3">
      <div className="flex items-baseline justify-between">
        <label htmlFor="quick-notes" className="text-xs font-bold tracking-[.06em] text-accent uppercase">
          Quick notes
        </label>
        <span className="text-xs text-muted">{status}</span>
      </div>
      <textarea
        id="quick-notes"
        value={sheet.notes}
        maxLength={4000}
        rows={6}
        onChange={(e) => update({ ...sheet, notes: e.target.value })}
        placeholder="Names, debts, clues, anything to remember."
        className={`${input} min-h-32 resize-y py-1 text-[13px] leading-[26px]`}
        style={{ background: "repeating-linear-gradient(var(--surface), var(--surface) 25px, var(--border) 26px)", backgroundAttachment: "local" }}
      />
    </section>
  );
}
