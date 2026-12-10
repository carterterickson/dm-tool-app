"use client";

// The character sheet, laid out like D&D Beyond's (Carter, Dec 10; review notes card #532): the
// sheet in the middle with Actions always showing, and what D&D Beyond hides behind tabs in the
// side columns. Left: wiki search, Inventory, Quick notes. Right: Features & traits / Background.
// Laptop always shows three columns; the page stops shrinking (scrolls sideways) before the
// middle gets cramped, and the menu folds to icons here for room. HP, inspiration, conditions,
// coins, uses and slots save a moment later (sheet5e/live.tsx). Build is the full editor.
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { RAIL_EVENT } from "@/features/shell/restore-scripts";
import { addQuickNote } from "../actions";
import type { TurnCard, TurnOption } from "../aids";
import { playHref } from "../wiki";
import { WikiSearch } from "../wiki-search";
import { ABILITIES, CONDITIONS, findBackground, findSpecies, signed, type Derived } from "./derive";
import { COIN_CP, COINS, exchange, heal, limitedFeatures, slotRows, takeDamage, withSlot, type Coin, type Limited } from "./limited";
import { RestPanel, useLive, type LiveProps } from "./live";
import type { TurnSpell } from "./turn5e";
import type { Sheet5e } from "./types";

type WikiRow = { id: string; name: string; type: string; summary: string; aliases: string[] };
export type QuickNote = { id: string; body: string; at: string };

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
  /** This player's quick notes (journal entries titled "Quick note"), newest first. */
  notes?: QuickNote[];
};

// ---- Small shared pieces --------------------------------------------------------------------

const small = "text-[10.5px] font-bold tracking-[.06em] text-muted uppercase";
const cardBox = "flex min-w-0 flex-col overflow-hidden rounded-xl border-[1.5px] border-border bg-surface";
const titleBar = "flex min-h-8 items-center justify-between gap-2 border-b border-border bg-surface-2 px-3 py-1";
const titleText = "text-[11px] font-bold tracking-[.08em] text-text uppercase";

/** A block with its name in a small title bar on top (card #532: every block clearly labeled). */
function Block({ label, children, className = "", body = "p-3", right }: { label: string; children: ReactNode; className?: string; body?: string; right?: ReactNode }) {
  return (
    <section aria-label={label} className={`${cardBox} ${className}`}>
      <div className={titleBar}>
        <h2 className={titleText}>{label}</h2>
        {right}
      </div>
      <div className={`flex min-h-0 flex-1 flex-col gap-2 ${body}`}>{children}</div>
    </section>
  );
}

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

function Pill({ children }: { children: ReactNode }) {
  return <b className="min-w-9 shrink-0 rounded-full border border-border bg-surface-2 px-2 text-center tabular-nums">{children}</b>;
}

/** Tabs that slide their panels sideways; the card keeps its height (card #532). */
function SlideTabs({ label, tabs, at, setAt, panels, size = "sm", pad = "px-3 py-2.5" }: { label: string; tabs: string[]; at: number; setAt: (i: number) => void; panels: ReactNode[]; size?: "sm" | "lg"; pad?: string }) {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div role="tablist" aria-label={label} className={`flex flex-wrap border-b border-border ${size === "lg" ? "gap-4 px-3" : "gap-1 px-3 pt-2 pb-1.5"}`}>
        {tabs.map((t, i) =>
          size === "lg" ? (
            <button key={t} type="button" role="tab" aria-selected={at === i} onClick={() => setAt(i)} className="-mb-px border-b-[2.5px] py-1.5 text-[12.5px] font-bold tracking-[.04em] uppercase" style={{ borderColor: at === i ? "var(--accent)" : "transparent", color: at === i ? "var(--accent)" : "var(--text-muted)" }}>
              {t}
            </button>
          ) : (
            <button key={t} type="button" role="tab" aria-selected={at === i} onClick={() => setAt(i)} className="rounded-md px-2 py-1 text-[11.5px] font-bold tracking-[.04em] uppercase" style={at === i ? { background: "var(--accent)", color: "var(--accent-contrast, #fff)" } : { background: "var(--surface-2)", color: "var(--text-muted)" }}>
              {t}
            </button>
          ),
        )}
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div className="flex h-full transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `translateX(-${at * 100}%)` }}>
          {panels.map((p, i) => (
            <div key={tabs[i]} role="tabpanel" aria-label={tabs[i]} inert={i !== at} className={`h-full w-full shrink-0 overflow-y-auto ${pad}`}>
              {p}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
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

/** On a laptop the menu folds to icons while the sheet is open, and comes back after (card #532). */
function useFoldRail() {
  useEffect(() => {
    const el = document.documentElement;
    if (window.innerWidth < 1024 || el.dataset.rail === "icons") return;
    el.dataset.rail = "icons";
    window.dispatchEvent(new Event(RAIL_EVENT));
    return () => {
      delete el.dataset.rail;
      window.dispatchEvent(new Event(RAIL_EVENT));
    };
  }, []);
}

export function SheetView(p: SheetViewProps) {
  const { sheet, d, update, status } = useLive(p.live);
  const [rest, setRest] = useState<"short" | "long" | null>(null);
  useFoldRail();
  if (!sheet || !d) return null;
  const limited = limitedFeatures(sheet, d);
  const setUsed = (f: Limited, used: number) => update({ ...sheet, uses: { ...sheet.uses, [f.key]: Math.max(0, Math.min(f.max, used)) } });
  const sp = findSpecies(sheet.species);
  const sub = sp?.sub.find((x) => x.id === sheet.sub || x.name === sheet.sub);
  const subclass = d.cls?.subclasses.find((x) => x.id === sheet.subclass || x.name === sheet.subclass);
  const who = [sp ? (sub ? `${sp.name} (${sub.name})` : sp.name) : "", d.cls ? `${d.cls.name} ${sheet.level}` : "", subclass?.name].filter(Boolean).join(" · ");

  // Laptop (sheet area 1000px and up): always three columns. Under 1140px the page scrolls
  // sideways instead of squeezing the middle (card #532: saving throws overlapped).
  return (
    <div className="@container/sheet">
      <h1 className="sr-only">{p.name}&apos;s character sheet</h1>
      <div className="@min-[1000px]/sheet:overflow-x-auto @min-[1000px]/sheet:pb-2">
        <div className="flex flex-col gap-3 @min-[1000px]/sheet:grid @min-[1000px]/sheet:min-w-[1140px] @min-[1000px]/sheet:grid-cols-[210px_minmax(0,1fr)_240px] @min-[1000px]/sheet:items-start">
          <div className="order-2 flex min-w-0 flex-col gap-3 @min-[1000px]/sheet:order-none">
            <WikiSearch campaignId={p.live.campaignId ?? ""} rows={p.rows} placeholder="Wiki search" />
            <InventoryBlock sheet={sheet} update={update} buildHref={p.buildHref} />
            <QuickNotesBlock sheet={sheet} campaignId={p.live.campaignId} notes={p.notes ?? []} />
          </div>
          <div className="order-1 min-w-0 @min-[1000px]/sheet:order-none">
            <Center {...p} sheet={sheet} d={d} update={update} status={status} limited={limited} setUsed={setUsed} who={who} rest={rest} setRest={setRest} />
          </div>
          <div className="order-3 min-w-0 @min-[1000px]/sheet:sticky @min-[1000px]/sheet:top-3 @min-[1000px]/sheet:order-none">
            <FeaturesBlock sheet={sheet} d={d} story={p.story} />
          </div>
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
      <div className="flex flex-col gap-3 @min-[660px]/c:grid @min-[660px]/c:grid-cols-[176px_196px_minmax(0,1fr)] @min-[660px]/c:items-start">
        <div className="contents @min-[660px]/c:flex @min-[660px]/c:flex-col @min-[660px]/c:gap-3">
          <SavesBlock d={d} className="order-2" />
          <SensesBlock d={d} className="order-3" />
          <ProfsBlock sheet={sheet} d={d} className="order-5" />
        </div>
        <div className="contents @min-[660px]/c:flex @min-[660px]/c:flex-col @min-[660px]/c:gap-3">
          <SkillsBlock d={d} className="order-4" />
        </div>
        <div className="contents @min-[660px]/c:flex @min-[660px]/c:min-w-0 @min-[660px]/c:flex-col @min-[660px]/c:gap-3">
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
      <ul className="grid grid-cols-2 gap-1.5 @min-[660px]/c:grid-cols-1 @min-[960px]/c:grid-cols-2">
        {ABILITIES.map((a) => (
          <li key={a.key} className="flex min-w-0 items-center justify-between gap-1 rounded-full border border-border py-0.5 pr-0.5 pl-2 text-xs font-semibold whitespace-nowrap">
            <span className="flex min-w-0 items-center gap-1.5">
              <Dot on={d.saves[a.key].prof} />
              {a.label}
              <span className="sr-only">{d.saves[a.key].prof ? " (proficient)" : ""}</span>
            </span>
            <Pill>{signed(d.saves[a.key].bonus)}</Pill>
          </li>
        ))}
      </ul>
    </Block>
  );
}

/** Label and value rows split by thin lines, so text and items read apart (card #532). */
function Rows({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <ul className="-my-1 flex flex-col">
      {rows.map(([v, t], i) => (
        <li key={i} className="flex items-center gap-2 border-t border-border py-1.5 text-[12.5px] font-semibold first:border-t-0">
          {v}
          <span className="min-w-0">{t}</span>
        </li>
      ))}
    </ul>
  );
}

function SensesBlock({ d, className }: { d: Derived; className: string }) {
  const rows: [ReactNode, ReactNode][] = [
    [<Pill key="p">{d.passive.perception}</Pill>, "Passive Perception"],
    [<Pill key="i">{d.passive.investigation}</Pill>, "Passive Investigation"],
    [<Pill key="n">{d.passive.insight}</Pill>, "Passive Insight"],
  ];
  if (d.darkvision > 0) rows.push([<Pill key="d">{d.darkvision}</Pill>, "Darkvision (ft)"]);
  return (
    <Block label="Senses" className={className}>
      <Rows rows={rows} />
    </Block>
  );
}

function ProfsBlock({ sheet, d, className }: { sheet: Sheet5e; d: Derived; className: string }) {
  const armor = d.profs.filter((x) => /armor|shield/i.test(x));
  const weapons = d.profs.filter((x) => /weapon/i.test(x));
  const tools = [...d.profs.filter((x) => !armor.includes(x) && !weapons.includes(x)), ...(sheet.otherProfs ? [sheet.otherProfs] : [])];
  const langs = (sheet.languages || "Common").split(/,\s*/).filter(Boolean);
  const rows: [string, string[]][] = [
    ["Armor", armor],
    ["Weapons", weapons],
    ["Tools", tools],
    ["Languages", langs],
  ];
  return (
    <Block label="Proficiencies & training" className={className}>
      <dl className="-my-1 flex flex-col text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k} className="border-t border-border py-1.5 first:border-t-0">
            <dt className={small}>{k}</dt>
            <dd className="mt-0.5 flex flex-wrap gap-1">
              {v.length ? (
                v.map((x) => (
                  <span key={x} className="rounded-md border border-border bg-surface-2 px-1.5 text-[12px] leading-5">
                    {x}
                  </span>
                ))
              ) : (
                <span className="text-muted">None</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Block>
  );
}

function SkillsBlock({ d, className }: { d: Derived; className: string }) {
  return (
    <Block label="Skills" className={className} body="px-3 pt-1 pb-2">
      <table className="w-full text-[13px]">
        <thead>
          <tr className={small}>
            <th className="w-9 pr-1 pb-1 text-left font-bold" title="Proficient (filled dot) or expertise (ringed dot)">
              Prof
            </th>
            <th className="w-9 pr-1 pb-1 text-left font-bold">Mod</th>
            <th className="pb-1 text-left font-bold">Skill</th>
            <th className="pb-1 text-right font-bold">Bonus</th>
          </tr>
        </thead>
        <tbody>
          {d.skills.map((s) => (
            <tr key={s.name} className="border-t border-border" title={s.source || undefined}>
              <td className="py-1 pl-1">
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
      <p className="mt-auto flex items-center gap-3 pt-1 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Dot on /> proficient
        </span>
        <span className="inline-flex items-center gap-2">
          <Dot on double /> expertise
        </span>
      </p>
    </Block>
  );
}

// ---- Initiative, AC, defenses and conditions ----------------------------------------------------

function CombatBlock({ sheet, d, update, className }: { sheet: Sheet5e; d: Derived; update: (s: Sheet5e) => void; className: string }) {
  const resist = [...new Set(d.features.flatMap((g) => g.items).flatMap((f) => [...f.text.matchAll(/[Rr]esistance to (\w+) damage/g)].map((m) => m[1].toLowerCase())))];
  const diceLeft = Math.max(0, sheet.level - sheet.hitDiceUsed);
  const setDeath = (k: "ok" | "fail", n: number) => update({ ...sheet, death: { ...sheet.death, [k]: n } });
  const center = "items-center justify-center text-center";
  return (
    <div className={`grid grid-cols-2 gap-2 @min-[960px]/c:grid-cols-[104px_104px_minmax(0,1fr)] ${className}`}>
      <Block label="Initiative" body={`p-2 ${center}`}>
        <b className="text-[30px] leading-none tabular-nums">{signed(d.init)}</b>
      </Block>
      <Block label="Armor class" body={`p-2 gap-0.5 ${center}`}>
        <b className="text-[30px] leading-none tabular-nums">{d.ac}</b>
        <span className="text-[11px] text-muted">{d.acFrom}</span>
      </Block>
      <Block label="Defenses & conditions" className="col-span-2 @min-[960px]/c:col-span-1" body="p-0">
        <div className="grid grid-cols-2 text-[13px]">
          <div className="border-r border-border px-3 py-2">
            <p className={small}>Defenses</p>
            {resist.length ? (
              <ul className="mt-0.5 flex flex-wrap gap-1">
                {resist.map((r) => (
                  <li key={r} className="rounded-md border border-border bg-surface-2 px-1.5 text-[12px] leading-5">
                    Resist {r}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">None</p>
            )}
          </div>
          <div className="px-3 py-2">
            <p className={small}>Conditions</p>
            <ul className="mt-0.5 flex flex-wrap gap-1">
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
              className="mt-1 max-w-full rounded-md border border-border bg-surface px-1 text-xs"
            >
              <option value="">Add…</option>
              {CONDITIONS.filter((c) => !sheet.conditions.includes(c)).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-3 py-1.5 text-xs">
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
      </Block>
    </div>
  );
}

// ---- Actions and Spells: the main block, always showing --------------------------------------

const KINDS = ["Attack", "Action", "Bonus action", "Reaction", "Other", "Limited use"] as const;

function ActionsBlock(p: CenterProps & { className: string }) {
  const { sheet, d, update, turn, spells } = p;
  const [top, setTop] = useState(0);
  const [kind, setKind] = useState(0);
  const [open, setOpen] = useState("");
  const weaponNames = new Set(d.attacks.map((a) => a.name.toLowerCase()));
  const attackSpells = spells.filter((s) => s.level === 0 && s.budget === "action" && (s.check || s.roll) && !weaponNames.has(s.name.toLowerCase()));
  const attackOpt = turn.action.find((o) => o.name === "Attack");
  const perAction = /twice/.test(attackOpt?.extra ?? "") ? 2 : Number(/attack (\d) times/.exec(attackOpt?.extra ?? "")?.[1] ?? 1);
  const byBudget = (b: TurnSpell["budget"]) => spells.filter((s) => s.budget === b && s.level > 0);
  const toggle = (k: string) => setOpen(open === k ? "" : k);
  const none = (t: string) => <p className="py-1 text-sm text-muted">{t}</p>;
  const optList = (opts: TurnOption[], extraSpells: TurnSpell[] = []) =>
    opts.length + extraSpells.length === 0 ? (
      none("Nothing here for this character.")
    ) : (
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
                  {o.rows?.map((r) => (
                    <p key={r} className="text-text">
                      {r}
                    </p>
                  ))}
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

  const attacks = (
    <div className="@container/act">
      <p className="pb-1 text-right text-xs text-muted">Attacks per action: {perAction}</p>
      <table className="w-full text-[13px]">
        <thead>
          <tr className={small}>
            <th className="py-1 text-left font-bold">Attack</th>
            <th className="py-1 text-left font-bold">Range</th>
            <th className="py-1 text-center font-bold">Hit / DC</th>
            <th className="py-1 text-center font-bold">Damage</th>
            <th className="hidden py-1 text-left font-bold @min-[480px]/act:table-cell">Notes</th>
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
              <td className="hidden py-1.5 pl-2 text-xs text-muted @min-[480px]/act:table-cell">{[a.type, a.notes].filter(Boolean).join(" · ")}</td>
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
              <td className="hidden py-1.5 pl-2 text-xs text-muted @min-[480px]/act:table-cell">{s.area}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {d.attacks.length + attackSpells.length === 0 && none("No weapons yet. Add them in Build.")}
    </div>
  );
  const limitedList = p.limited.length ? (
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
  ) : (
    none("No limited-use features.")
  );
  const panels = [
    attacks,
    optList(turn.action.filter((o) => o.name !== "Attack")),
    optList(
      turn.bonus.filter((o) => !o.spells),
      byBudget("bonus"),
    ),
    optList(
      turn.reaction.filter((o) => !o.spells),
      byBudget("reaction"),
    ),
    optList(turn.free),
    limitedList,
  ];
  const tops = spells.length ? ["Actions", "Spells"] : ["Actions"];
  return (
    // Fixed height so the card never jumps as tabs change (card #532).
    <Block label="Actions" className={`h-[560px] ${p.className}`} body="p-0">
      <SlideTabs
        label="Actions or spells"
        size="lg"
        tabs={tops}
        at={top}
        setAt={setTop}
        pad=""
        panels={[
          <SlideTabs key="a" label="Kind of action" tabs={[...KINDS]} at={kind} setAt={setKind} panels={panels} />,
          ...(spells.length
            ? [
                <div key="s" className="h-full overflow-y-auto px-3 py-2.5">
                  <SpellsTab sheet={sheet} d={d} update={update} spells={spells} open={open} toggle={toggle} limited={p.limited} setUsed={p.setUsed} />
                </div>,
              ]
            : []),
        ]}
      />
    </Block>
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

type Pop = { name: string; text: string; top: number; left: number; pinned: boolean };

/** A small box over the page with a feature's details: hover shows it, a click keeps it open. */
function FeaturePop({ pop, close }: { pop: Pop; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    const away = (e: MouseEvent) => pop.pinned && !ref.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest?.("[data-feature]") && close();
    // Scrolling the page away closes the box; its own long text, or a nudge from the tap, does not.
    const start = new Map<EventTarget, number>();
    const scroll = (e: Event) => {
      const t = e.target as Node;
      if (!t || ref.current?.contains(t)) return;
      const el = (t === document ? document.scrollingElement : t) as Element | null;
      const top = el?.scrollTop ?? 0;
      if (!start.has(t)) start.set(t, top);
      if (Math.abs(top - (start.get(t) ?? top)) > 40) close();
    };
    window.addEventListener("keydown", key);
    window.addEventListener("mousedown", away);
    window.addEventListener("scroll", scroll, true);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("mousedown", away);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [pop.pinned, close]);
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={pop.name}
      className="fixed z-50 flex max-h-[60vh] w-[min(340px,calc(100vw-16px))] flex-col overflow-hidden rounded-xl border-[1.5px] border-border bg-surface shadow-xl"
      style={{ top: pop.top, left: pop.left }}
    >
      <div className={titleBar}>
        <h3 className="text-sm font-bold">{pop.name}</h3>
        {pop.pinned && (
          <button type="button" onClick={close} aria-label="Close" className="grid size-7 place-items-center rounded-md text-muted hover:bg-surface hover:text-text">
            ×
          </button>
        )}
      </div>
      <p className="overflow-y-auto px-3 py-2 text-[13px] leading-snug whitespace-pre-line">{pop.text || <span className="text-muted">No details written for this one. Add them in Build.</span>}</p>
    </div>
  );
}

function placePop(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const w = Math.min(340, window.innerWidth - 16);
  // Beside the item (left of the right-hand column) when there's room, else under it.
  const beside = r.left - w - 8 >= 8;
  const left = beside ? r.left - w - 8 : Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
  const top = beside ? Math.max(8, Math.min(r.top - 8, window.innerHeight - 320)) : Math.min(r.bottom + 6, window.innerHeight - 200);
  return { top, left };
}

function FeaturesBlock({ sheet, d, story }: { sheet: Sheet5e; d: Derived; story: SheetViewProps["story"] }) {
  const [tab, setTab] = useState(0);
  const [pop, setPop] = useState<Pop | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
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
  const close = () => setPop(null);
  const open = (el: HTMLElement, name: string, text: string, pinned: boolean) => setPop({ name, text, pinned, ...placePop(el) });
  const features = d.features.length ? (
    <div className="flex flex-col gap-2.5">
      {d.features.map((g) => (
        <div key={g.group}>
          <p className="text-xs font-bold tracking-[.06em] text-accent uppercase">{g.group}</p>
          <ul className="flex flex-col">
            {g.items
              .filter((f) => !hidden.test(f.name))
              .map((f) => (
                <li key={f.name} className="border-t border-border first:border-t-0">
                  <button
                    type="button"
                    data-feature
                    aria-haspopup="dialog"
                    aria-expanded={pop?.name === f.name && pop.pinned}
                    onClick={(e) => (pop?.name === f.name && pop.pinned ? close() : open(e.currentTarget, f.name, f.text, true))}
                    onMouseEnter={(e) => {
                      const el = e.currentTarget;
                      clearTimeout(hoverTimer.current);
                      if (!pop?.pinned && window.matchMedia("(hover: hover)").matches) hoverTimer.current = setTimeout(() => open(el, f.name, f.text, false), 350);
                    }}
                    onMouseLeave={() => {
                      clearTimeout(hoverTimer.current);
                      setPop((x) => (x && !x.pinned ? null : x));
                    }}
                    className="flex w-full items-baseline justify-between gap-2 py-1.5 text-left text-sm font-semibold hover:text-accent"
                  >
                    {f.name}
                    <span className="text-muted" aria-hidden="true">
                      ›
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  ) : (
    <p className="text-sm text-muted">Pick a species and class in Build to fill these in.</p>
  );
  const background = storyRows.length ? (
    <dl className="flex flex-col text-[13px]">
      {storyRows.map(([k, v]) => (
        <div key={k} className="border-t border-border py-1.5 first:border-t-0">
          <dt className={small}>{k}</dt>
          <dd className="leading-snug whitespace-pre-line">{v}</dd>
        </div>
      ))}
    </dl>
  ) : (
    <p className="text-sm text-muted">Add a background and story in Build.</p>
  );
  return (
    // Fixed height: switching tabs slides, the card never changes size (card #532).
    <Block label="Features & traits" body="p-0" className="h-[640px] @min-[1000px]/sheet:h-[calc(100vh-7rem)] @min-[1000px]/sheet:max-h-[980px] @min-[1000px]/sheet:min-h-[560px]">
      <SlideTabs label="Features or background" size="lg" tabs={["Features", "Background"]} at={tab} setAt={setTab} panels={[features, background]} />
      {pop && <FeaturePop pop={pop} close={close} />}
    </Block>
  );
}

// ---- Inventory and coins -------------------------------------------------------------------------

const COIN_NAME: Record<Coin, string> = { cp: "copper", sp: "silver", ep: "electrum", gp: "gold", pp: "platinum" };

function CoinBox({ c, value, set }: { c: Coin; value: number; set: (n: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const btn = "grid h-5 w-full place-items-center text-[13px] leading-none text-muted hover:bg-surface-2 hover:text-text disabled:opacity-40";
  return (
    <div className="flex flex-col items-stretch overflow-hidden rounded-lg border border-border text-center">
      <button type="button" className={btn} aria-label={`Add 1 ${COIN_NAME[c]}`} onClick={() => set(value + 1)}>
        +
      </button>
      <span className="border-t border-border pt-0.5 text-[10px] font-semibold text-muted uppercase">{c}</span>
      {editing ? (
        <input
          autoFocus
          inputMode="numeric"
          aria-label={`${COIN_NAME[c]} pieces`}
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 6))}
          onBlur={() => {
            set(Number(draft) || 0);
            setEditing(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setEditing(false);
          }}
          className="mx-0.5 h-6 rounded bg-surface-2 text-center text-sm font-bold tabular-nums"
        />
      ) : (
        <button
          type="button"
          title="Click to type a number"
          aria-label={`${value} ${COIN_NAME[c]}, click to change`}
          onClick={() => {
            setDraft(String(value));
            setEditing(true);
          }}
          className="h-6 truncate px-0.5 text-sm font-bold tabular-nums hover:bg-surface-2"
        >
          {value}
        </button>
      )}
      <button type="button" className={`${btn} border-t border-border`} aria-label={`Take 1 ${COIN_NAME[c]}`} disabled={value <= 0} onClick={() => set(value - 1)}>
        −
      </button>
    </div>
  );
}

function Converter({ coins, setCoins }: { coins: Record<Coin, number>; setCoins: (c: Record<Coin, number>) => void }) {
  const [amount, setAmount] = useState("");
  const [from, setFrom] = useState<Coin>("gp");
  const [to, setTo] = useState<Coin>("sp");
  const n = Number(amount) || 0;
  const worth = n * COIN_CP[from];
  const got = Math.floor(worth / COIN_CP[to]);
  const left = worth - got * COIN_CP[to];
  const next = exchange(coins, n, from, to);
  const sel = "h-7 rounded-md border border-border bg-surface px-1 text-xs uppercase";
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-surface-2 p-2 text-xs" role="group" aria-label="Coin converter">
      <div className="flex items-center gap-1">
        <input inputMode="numeric" aria-label="Amount to convert" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 6))} className="h-7 w-14 rounded-md border border-border bg-surface text-center tabular-nums" />
        <select aria-label="From coin" value={from} onChange={(e) => setFrom(e.target.value as Coin)} className={sel}>
          {COINS.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <span className="text-muted">=</span>
        <b className="tabular-nums">{got}</b>
        <select aria-label="To coin" value={to} onChange={(e) => setTo(e.target.value as Coin)} className={sel}>
          {COINS.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      {left > 0 && n > 0 && <p className="text-muted">plus {left} cp left over</p>}
      <button
        type="button"
        disabled={!next}
        onClick={() => {
          if (next) setCoins(next);
          setAmount("");
        }}
        className="h-7 rounded-md border border-border bg-surface font-semibold disabled:opacity-50"
        title={next ? "Swap the coins in your purse" : n > coins[from] ? `You have ${coins[from]} ${from}` : "Type an amount"}
      >
        Swap in my purse
      </button>
    </div>
  );
}

function InventoryBlock({ sheet, update, buildHref }: { sheet: Sheet5e; update: (s: Sheet5e) => void; buildHref: string }) {
  const [calc, setCalc] = useState(false);
  const setCoins = (coins: Record<Coin, number>) => update({ ...sheet, coins });
  const total = COINS.reduce((t, c) => t + sheet.coins[c] * COIN_CP[c], 0) / 100;
  return (
    <Block
      label="Inventory"
      right={
        <Link href={`${buildHref}#gear`} className="text-xs text-muted hover:underline">
          Edit
        </Link>
      }
    >
      <div className="grid grid-cols-5 gap-1">
        {COINS.map((c) => (
          <CoinBox key={c} c={c} value={sheet.coins[c]} set={(n) => setCoins({ ...sheet.coins, [c]: Math.max(0, Math.min(999999, n)) })} />
        ))}
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted">
          Worth <b className="text-text tabular-nums">{total.toLocaleString(undefined, { maximumFractionDigits: 2 })} gp</b>
        </span>
        <button type="button" aria-expanded={calc} onClick={() => setCalc(!calc)} className="rounded-md border border-border px-2 py-0.5 font-semibold hover:bg-surface-2">
          {calc ? "Close" : "Convert"}
        </button>
      </div>
      {calc && <Converter coins={sheet.coins} setCoins={setCoins} />}
      <div className="max-h-56 overflow-y-auto border-t border-border pt-1">
        {sheet.gear.length ? (
          <ul className="flex flex-col text-[13px]">
            {sheet.gear.map((g, i) => (
              <li key={`${g.name}-${i}`} className="flex items-center justify-between gap-2 border-t border-border py-1 first:border-t-0">
                <span className="min-w-0">
                  {g.name}
                  {g.qty > 1 && <span className="text-muted"> ×{g.qty}</span>}
                </span>
                {(g.equipped || g.note) && <span className="max-w-[45%] shrink-0 truncate rounded-full border border-border px-1.5 text-[10.5px] text-muted">{g.equipped ? "equipped" : g.note}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Nothing yet.</p>
        )}
      </div>
      <p className="text-xs text-muted">Attuned {sheet.attuned.filter(Boolean).length} of 3</p>
    </Block>
  );
}

// ---- Quick notes ---------------------------------------------------------------------------------

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** Type a note, Add (or Enter): it goes to the player's Journal as a "Quick note" (card #532). */
function QuickNotesBlock({ sheet, campaignId, notes }: { sheet: Sheet5e; campaignId?: string; notes: QuickNote[] }) {
  const [list, setList] = useState(notes);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const now = new Date();
  const today = list.filter((n) => sameDay(new Date(n.at), now));
  const add = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    const res = campaignId ? await addQuickNote(campaignId, body) : ({ ok: false, error: "Preview: not saved" } as const);
    setBusy(false);
    if (res.ok || res.error.startsWith("Preview")) {
      setList((l) => [{ id: res.ok ? res.id : `local-${Date.now()}`, body, at: res.ok ? res.at : new Date().toISOString() }, ...l]);
      setText("");
      setMsg(res.ok ? "" : res.error);
    } else setMsg(res.error);
  };
  const journal = campaignId ? playHref(campaignId, "/journal") : "#";
  return (
    <Block
      label="Quick notes"
      className="h-[340px]"
      right={
        <Link href={journal} className="rounded-full border border-border px-2 text-[11px] font-semibold text-muted hover:text-text" title="All your notes in the Journal">
          {today.length} today →
        </Link>
      }
    >
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <input
          value={text}
          maxLength={2000}
          onChange={(e) => setText(e.target.value)}
          aria-label="New quick note"
          placeholder="Names, debts, clues…"
          className="h-8 min-w-0 flex-1 rounded-md border border-border bg-surface-2 px-2 text-[13px]"
        />
        <button type="submit" disabled={!text.trim() || busy} className="h-8 shrink-0 rounded-md border border-border px-2 text-xs font-semibold hover:bg-surface-2 disabled:opacity-50">
          Add note
        </button>
      </form>
      {msg && (
        <p className="text-xs text-muted" role="status">
          {msg}
        </p>
      )}
      <ul className="-mx-3 min-h-0 flex-1 overflow-y-auto px-3 text-[13px]" aria-label="This session's notes">
        {today.map((n) => (
          <li key={n.id} className="flex gap-2 border-t border-border py-1.5 leading-snug first:border-t-0">
            <span className="shrink-0 text-[11px] text-muted tabular-nums">{new Date(n.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
            <span className="min-w-0 break-words whitespace-pre-line">{n.body}</span>
          </li>
        ))}
        {!today.length && <li className="py-1 text-muted">No notes yet this session.</li>}
        {sheet.notes.trim() && (
          <li className="border-t border-border pt-1.5">
            <p className={small}>Earlier notes</p>
            <p className="leading-snug whitespace-pre-line text-muted">{sheet.notes}</p>
          </li>
        )}
      </ul>
    </Block>
  );
}
