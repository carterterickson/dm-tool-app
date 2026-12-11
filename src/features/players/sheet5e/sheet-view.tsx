"use client";

// The character sheet, laid out like D&D Beyond's (Carter, Dec 10; review notes card #532): the
// sheet in the middle with Actions always showing, and what D&D Beyond hides behind tabs in the
// side columns. Left: wiki search, Inventory, Quick notes. Right: Features & traits / Background.
// Laptop always shows three columns; the page stops shrinking (scrolls sideways) before the
// middle gets cramped, and the menu folds to icons here for room. HP, inspiration, conditions,
// coins, uses and slots save a moment later (sheet5e/live.tsx). Build is the full editor.
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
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
  /** A DM previewing as the player: quick notes can't be saved. */
  preview?: boolean;
};

// ---- Small shared pieces --------------------------------------------------------------------

const small = "text-[10.5px] font-bold tracking-[.06em] text-muted uppercase";
// "relative" keeps each block's hidden screen-reader labels inside its own clip; without it a label in a scrolled-off row makes the page scroll.
const cardBox = "relative flex min-w-0 flex-col overflow-hidden rounded-xl border-[1.5px] border-border bg-surface";
const titleBar = "flex min-h-8 items-center justify-between gap-2 border-b border-border bg-surface-2 px-3 py-1";
const titleText = "text-[11px] font-bold tracking-[.08em] text-text uppercase";
/** A side column: one tinted panel the height of the sheet, with sections inside (card #557). */
const sidebar = "relative flex min-w-0 flex-col overflow-hidden rounded-2xl border-[1.5px] border-border bg-surface-2 shadow-[inset_0_1px_0_var(--surface)]";
/** A section heading inside a sidebar. */
function SideHead({ label, right }: { label: string; right?: ReactNode }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-2 border-y border-border bg-surface px-3 py-1">
      <h2 className={titleText}>{label}</h2>
      {right}
    </div>
  );
}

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
        <div className="absolute inset-0 flex transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `translateX(-${at * 100}%)` }}>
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

/**
 * Card #585: on a laptop the whole sheet fits the window, no page scroll. Measures the room from
 * the grid's top to the bottom of the window; columns scroll inside only if the window is tiny.
 */
function useFitHeight() {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Room = window height, less where the sheet starts, less what sits under it: every wrapper's
    // bottom padding and border, and a sideways scrollbar if a wrapper shows one. None of these depend
    // on the sheet's own height, so measuring again at any moment gives the same answer.
    let frame = 0;
    const measure = () => {
      let below = 0;
      for (let n = el.parentElement; n; n = n.parentElement) {
        const cs = getComputedStyle(n);
        below += (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
        if (n !== document.documentElement && n !== document.body) below += Math.max(0, n.offsetHeight - n.clientHeight - (parseFloat(cs.borderTopWidth) || 0) - (parseFloat(cs.borderBottomWidth) || 0));
      }
      setH(Math.floor(window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - below));
    };
    const queue = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    // Anything that moves the sheet later (web fonts landing, the rail folding, a banner) measures again.
    const watch = new ResizeObserver(queue);
    watch.observe(document.body);
    if (el.parentElement) watch.observe(el.parentElement);
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      window.removeEventListener("resize", queue);
    };
  }, []);
  return { ref, h };
}

export function SheetView(p: SheetViewProps) {
  const { sheet, d, update, status } = useLive(p.live);
  const { ref: fitRef, h: fitH } = useFitHeight();
  const [rest, setRest] = useState<"short" | "long" | null>(null);
  useFoldRail();
  if (!sheet || !d) return null;
  const limited = limitedFeatures(sheet, d);
  const setUsed = (f: Limited, used: number) => update({ ...sheet, uses: { ...sheet.uses, [f.key]: Math.max(0, Math.min(f.max, used)) } });
  const sp = findSpecies(sheet.species);
  const sub = sp?.sub.find((x) => x.id === sheet.sub || x.name === sheet.sub);
  const subclass = d.cls?.subclasses.find((x) => x.id === sheet.subclass || x.name === sheet.subclass);
  const who = [sp ? (sub ? `${sp.name} (${sub.name})` : sp.name) : "", d.cls ? `${d.cls.name} ${sheet.level}` : "", subclass?.name].filter(Boolean).join(" · ");

  // Laptop (sheet area 1000px and up): always three columns. Under 1160px the page scrolls
  // sideways instead of squeezing the middle (card #532: saving throws overlapped).
  return (
    <div className="@container/sheet">
      <h1 className="sr-only">{p.name}&apos;s character sheet</h1>
      <div className="@min-[1000px]/sheet:overflow-x-auto @min-[1000px]/sheet:pb-2">
        {/* Card #557: the side columns are their own full-height sidebars (a tinted panel, not more
            cards), and every column ends at the same line at the bottom. */}
        <div
          ref={fitRef}
          data-fit={fitH ? "ready" : undefined}
          style={{ "--fit": `${Math.max(600, fitH)}px` } as CSSProperties}
          className="flex flex-col gap-4 @min-[1000px]/sheet:grid @min-[1000px]/sheet:h-[var(--fit)] @min-[1000px]/sheet:min-w-[1160px] @min-[1000px]/sheet:grid-cols-[220px_minmax(0,1fr)_240px] @min-[1000px]/sheet:grid-rows-[minmax(0,1fr)] @min-[1000px]/sheet:items-stretch"
        >
          <aside aria-label="Search, inventory and notes" className={`${sidebar} order-2 @min-[1000px]/sheet:order-none`}>
            <div className="p-3 pb-1">
              <WikiSearch campaignId={p.live.campaignId ?? ""} rows={p.rows} placeholder="Wiki search" />
            </div>
            <InventoryBlock sheet={sheet} update={update} buildHref={p.buildHref} />
            <QuickNotesBlock campaignId={p.live.campaignId} notes={p.notes ?? []} earlier={sheet.notes} preview={p.preview} />
          </aside>
          <div className="order-1 min-w-0 @min-[1000px]/sheet:order-none @min-[1000px]/sheet:min-h-0">
            <Center {...p} sheet={sheet} d={d} update={update} status={status} limited={limited} setUsed={setUsed} who={who} rest={rest} setRest={setRest} />
          </div>
          <aside aria-label="Features and background" className={`${sidebar} order-3 h-[680px] @min-[1000px]/sheet:order-none @min-[1000px]/sheet:h-auto`}>
            <FeaturesBlock sheet={sheet} d={d} story={p.story} limited={limited} />
          </aside>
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
      className="inline-flex min-h-9 items-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-2"
      style={p.rest === r ? { background: "var(--accent-soft)" } : undefined}
    >
      {label}
    </button>
  );
  return (
    <div className="@container/c flex h-full min-h-0 flex-col gap-2.5">
      {/* Header: who, then rests and Build. */}
      <section aria-label="Character" className="flex flex-wrap items-center gap-3 rounded-xl border-[1.5px] border-border bg-surface px-3 py-2">
        {p.portrait ? (
          // eslint-disable-next-line @next/next/no-img-element -- player-supplied URL, any host
          <img src={p.portrait} alt="" className="size-11 shrink-0 rounded-lg object-cover" />
        ) : (
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-accent-soft font-serif text-xl font-semibold" aria-hidden="true">
            {p.name.slice(0, 1)}
          </span>
        )}
        <div className="min-w-0">
          <p className="flex items-baseline gap-2">
            <span className="font-serif text-xl leading-tight font-semibold">{p.name}</span>
            {/* Save status sits by the name so it never wraps the header (card #585). */}
            <span className="truncate text-xs text-muted" aria-live="polite">
              {p.status}
            </span>
          </p>
          <p className="text-sm text-muted">{p.who || "Pick a species and class in Build"}</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {restBtn("short", "Short rest")}
          {restBtn("long", "Long rest")}
          <Link href={p.buildHref} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-2">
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
      <div className="flex flex-col gap-3 @min-[660px]/c:grid @min-[660px]/c:min-h-0 @min-[660px]/c:flex-1 @min-[660px]/c:grid-cols-[180px_206px_minmax(0,1fr)] @min-[660px]/c:grid-rows-[minmax(0,1fr)] @min-[660px]/c:items-stretch @min-[660px]/c:gap-2.5">
        <div className="contents @min-[660px]/c:flex @min-[660px]/c:min-h-0 @min-[660px]/c:flex-col @min-[660px]/c:gap-2.5 @min-[660px]/c:overflow-y-auto">
          {/* Codex on #601: these cards keep their content height; the column scrolls instead. */}
          <SavesBlock d={d} className="order-2 shrink-0" />
          <SensesBlock d={d} className="order-3 shrink-0" />
          <ProfsBlock sheet={sheet} d={d} className="order-5 shrink-0 @min-[660px]/c:flex-[1_0_auto]" />
        </div>
        <div className="contents @min-[660px]/c:flex @min-[660px]/c:min-h-0 @min-[660px]/c:flex-col">
          <SkillsBlock d={d} className="order-4 @min-[660px]/c:min-h-0 @min-[660px]/c:flex-1" />
        </div>
        <div className="contents @min-[660px]/c:flex @min-[660px]/c:min-h-0 @min-[660px]/c:min-w-0 @min-[660px]/c:flex-col @min-[660px]/c:gap-2.5">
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
  const vital = (label: string, value: ReactNode, sub: string, name: string, title?: string) => (
    <section aria-label={name} title={title} className="flex min-w-0 flex-col items-center justify-center rounded-xl border border-border bg-surface px-1 py-1 text-center">
      <span className={small}>{label}</span>
      <span className="flex items-baseline gap-1">
        <b className="text-[19px] leading-tight tabular-nums">{value}</b>
        {sub && <span className="text-[10.5px] text-muted">{sub}</span>}
      </span>
    </section>
  );
  return (
    <div className="flex flex-col gap-2">
    <div className="grid grid-cols-3 gap-2 @min-[560px]/c:grid-cols-6">
      {ABILITIES.map((a) => (
        <div key={a.key} className="flex flex-col items-center rounded-xl border border-border bg-surface px-1 py-1 text-center" title={a.name}>
          <span className={small}>{a.name}</span>
          {/* Card #585: modifier and score side by side keep the row short. */}
          <span className="flex items-center gap-1.5">
            <b className="text-[20px] leading-tight tabular-nums">{signed(d.mods[a.key])}</b>
            <span className="rounded-full border border-border bg-surface-2 px-1.5 text-[11px] font-bold tabular-nums" aria-label={`score ${sheet.scores[a.key]}`}>
              {sheet.scores[a.key]}
            </span>
          </span>
        </div>
      ))}
    </div>
    {/* Card #585: Initiative and AC moved up here, so Actions gets the room below. */}
    <div className="grid grid-cols-3 gap-2 @min-[560px]/c:grid-cols-[repeat(5,minmax(0,1fr))_minmax(290px,3fr)]">
      {vital("Init.", signed(d.init), "", "Initiative")}
      {vital("AC", d.ac, "", "Armor class", d.acFrom)}
      {vital("Prof.", signed(d.pb), "", "Proficiency bonus")}
      {vital("Speed", d.speed, "ft", "Speed")}
      <button
        type="button"
        aria-pressed={sheet.inspiration}
        onClick={() => update({ ...sheet, inspiration: !sheet.inspiration })}
        title={sheet.inspiration ? "Heroic Inspiration: you have it (tap when spent)" : "Heroic Inspiration: tap when you get it"}
        className="flex min-w-0 flex-col items-center justify-center rounded-xl border border-border bg-surface px-1 py-1 text-center hover:bg-surface-2"
      >
        <span className={small}>Heroic</span>
        <span className="flex items-center gap-1">
          <span
            className="my-1 inline-block size-4 rounded-full border-2"
            style={{ borderColor: "var(--accent)", background: sheet.inspiration ? "var(--accent)" : "transparent" }}
            aria-hidden="true"
          />
          <span className="sr-only">Inspiration</span>
        </span>
      </button>
      {/* HP: Heal / amount / Damage, then Current, Max, Temp. */}
      <section aria-label="Hit points" className="col-span-3 flex items-center gap-2.5 rounded-xl border border-border bg-surface px-2.5 py-1 @min-[560px]/c:col-span-1">
        <div className="flex shrink-0 items-center gap-1">
          <input
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 3))}
            aria-label="Amount"
            placeholder="0"
            className="h-[50px] w-11 rounded-md border border-border bg-surface-2 text-center text-sm tabular-nums"
          />
          <div className="flex flex-col gap-0.5">
            <button type="button" disabled={!n} onClick={() => apply(heal(sheet, d, n))} className="h-6 rounded-md border border-border px-1.5 text-[10.5px] font-bold tracking-wide uppercase disabled:opacity-50" style={{ color: "var(--good)" }}>
              Heal
            </button>
            <button type="button" disabled={!n} onClick={() => apply(takeDamage(sheet, d, n))} className="h-6 rounded-md border border-border px-1.5 text-[10.5px] font-bold tracking-wide uppercase disabled:opacity-50" style={{ color: "var(--bad)" }}>
              Damage
            </button>
          </div>
        </div>
        <div className="grid min-w-0 flex-1 grid-cols-3 text-center">
          <div>
            <span className={small}>Current</span>
            <b className="block text-[20px] leading-tight tabular-nums" aria-label={`${d.hp} of ${d.hpMax} hit points`}>
              {d.hp}
            </b>
          </div>
          <div>
            <span className={small}>Max</span>
            <b className="block text-[20px] leading-tight tabular-nums">{d.hpMax}</b>
          </div>
          <label className="flex flex-col items-center">
            <span className={small}>Temp</span>
            <input
              inputMode="numeric"
              value={sheet.temp || ""}
              placeholder="–"
              onChange={(e) => update({ ...sheet, temp: Math.min(999, Number(e.target.value.replace(/\D/g, "")) || 0) })}
              aria-label="Temp HP"
              className="w-12 rounded-md bg-transparent text-center text-[20px] leading-tight font-bold tabular-nums placeholder:text-muted focus:bg-surface-2"
            />
          </label>
        </div>
      </section>
    </div>
    </div>
  );
}


// ---- Left-hand blocks of the body ---------------------------------------------------------------

function SavesBlock({ d, className }: { d: Derived; className: string }) {
  return (
    <Block label="Saving throws" className={className} body="p-2">
      <ul className="grid grid-cols-2 gap-1">
        {ABILITIES.map((a) => (
          <li key={a.key} className="flex min-w-0 items-center justify-between gap-1 rounded-full border border-border py-0.5 pr-0.5 pl-1.5 text-xs font-semibold whitespace-nowrap">
            <span className="flex min-w-0 items-center gap-1.5">
              <Dot on={d.saves[a.key].prof} />
              {a.label}
              <span className="sr-only">{d.saves[a.key].prof ? " (proficient)" : ""}</span>
            </span>
            <b className="min-w-7 shrink-0 rounded-full border border-border bg-surface-2 px-1 text-center tabular-nums">{signed(d.saves[a.key].bonus)}</b>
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
        <li key={i} className="flex items-center gap-2 border-t border-border py-1 text-[12.5px] leading-tight font-semibold first:border-t-0">
          {v}
          <span className="min-w-0">{t}</span>
        </li>
      ))}
    </ul>
  );
}

function SensesBlock({ d, className }: { d: Derived; className: string }) {
  const rows: [ReactNode, ReactNode][] = [
    [<Pill key="p">{d.passive.perception}</Pill>, "Perception"],
    [<Pill key="i">{d.passive.investigation}</Pill>, "Investigation"],
    [<Pill key="n">{d.passive.insight}</Pill>, "Insight"],
  ];
  if (d.darkvision > 0) rows.push([<Pill key="d">{d.darkvision}</Pill>, "Darkvision (ft)"]);
  // Card #585: "Passive" moved to the title so each row fits on one line.
  return (
    <Block label="Passive senses" className={className} body="px-3 py-2">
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
    <Block label="Proficiencies" className={className} body="px-3 py-2">
      <dl className="-my-1 flex flex-col text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-wrap items-center gap-1 border-t border-border py-1 first:border-t-0">
            <dt className={`${small} mr-0.5`}>{k}</dt>
            <dd className="contents">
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
    <Block label="Skills" className={className} body="overflow-y-auto px-2.5 pt-1 pb-1.5">
      <table className="w-full text-[12.5px] leading-4">
        <thead>
          <tr className={small}>
            <th className="w-5 pb-0.5 text-left font-bold" title="Proficient (filled dot) or expertise (ringed dot)">
              <span className="sr-only">Proficient</span>
            </th>
            <th className="w-7 pb-0.5 text-left font-bold">Mod</th>
            <th className="pb-0.5 pl-0.5 text-left font-bold">Skill</th>
            <th className="pb-0.5 text-right font-bold">Bonus</th>
          </tr>
        </thead>
        <tbody>
          {d.skills.map((s) => (
            <tr key={s.name} className="border-t border-border" title={s.source || undefined}>
              <td className="py-[2px] pl-0.5">
                <Dot on={s.prof > 0} double={s.prof === 2} />
                <span className="sr-only">{s.prof === 2 ? "Expertise" : s.prof ? "Proficient" : ""}</span>
              </td>
              <td className="py-[2px] text-[10px] font-bold text-muted uppercase">{s.ability}</td>
              <td className="py-[2px] pl-0.5 whitespace-nowrap">{s.name}</td>
              <td className="py-[2px] text-right">
                <b className="inline-block min-w-8 rounded-md border border-border text-center tabular-nums">{signed(s.bonus)}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-auto flex items-center gap-3 text-[11px] text-muted">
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
  return (
    <div className={className}>
      <Block label="Defenses & conditions" body="p-0">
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
    // Fixed by the page, not by the tab's contents, so the card never jumps as tabs change; on a
    // laptop it grows to end level with the other columns (card #557).
    <Block label="Actions" className={`h-[560px] @min-[660px]/c:h-auto @min-[660px]/c:min-h-56 @min-[660px]/c:flex-1 ${p.className}`} body="p-0">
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

/**
 * Features & traits shown in place, no clicking needed (card #557). The key ones (limited uses and
 * short ones) start open; opening another closes the rest, so the column always has room.
 */
function FeaturesBlock({ sheet, d, story, limited }: { sheet: Sheet5e; d: Derived; story: SheetViewProps["story"]; limited: Limited[] }) {
  const [tab, setTab] = useState(0);
  const hidden = /^(Size|Speed|Creature Type|Ability Score Increase|Languages|Proficiencies|Hit Points)$/i;
  const items = d.features.flatMap((g) => g.items.filter((f) => !hidden.test(f.name)).map((f) => ({ ...f, group: g.group })));
  const limitedNames = new Set(limited.map((f) => f.name.toLowerCase().replace(/\s*\(.*\)$/, "")));
  const key = [...items.filter((f) => limitedNames.has(f.name.toLowerCase())), ...items.filter((f) => f.text && f.text.length <= 240)].map((f) => `${f.group}/${f.name}`);
  const [open, setOpen] = useState<Set<string>>(() => new Set(key.slice(0, 4)));
  const toggle = (k: string) => setOpen((o) => (o.has(k) ? new Set([...o].filter((x) => x !== k)) : new Set([k])));
  const bg = findBackground(sheet.background);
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
  const features = d.features.length ? (
    <div className="flex flex-col gap-3">
      {d.features.map((g) => (
        <div key={g.group}>
          <p className="text-xs font-bold tracking-[.06em] text-accent uppercase">{g.group}</p>
          <ul className="flex flex-col">
            {g.items
              .filter((f) => !hidden.test(f.name))
              .map((f) => {
                const k = `${g.group}/${f.name}`;
                const on = open.has(k);
                return (
                  <li key={f.name} className="border-t border-border first:border-t-0">
                    <button type="button" aria-expanded={on} onClick={() => toggle(k)} className="flex w-full items-baseline justify-between gap-2 pt-1.5 pb-1 text-left text-sm font-semibold hover:text-accent">
                      {f.name}
                      <span className={`text-muted transition-transform motion-reduce:transition-none ${on ? "rotate-90" : ""}`} aria-hidden="true">
                        ›
                      </span>
                    </button>
                    {on && <p className="pb-2 text-[13px] leading-snug whitespace-pre-line text-muted">{f.text || "No details written for this one. Add them in Build."}</p>}
                  </li>
                );
              })}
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
    <section aria-label="Features & traits" className="flex min-h-0 flex-1 flex-col">
      <SideHead label="Features & traits" />
      <SlideTabs label="Features or background" size="lg" tabs={["Features", "Background"]} at={tab} setAt={setTab} panels={[features, background]} />
    </section>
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
  const sel = "h-8 min-w-0 flex-1 rounded-md border border-border bg-surface px-1 text-sm";
  return (
    // Stacked rows so it fits the column (card #557: it was cramped and the button hung off).
    <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-surface p-2 text-sm" role="group" aria-label="Coin converter">
      <div className="flex items-center gap-1.5">
        <span className="w-10 shrink-0 text-xs text-muted">Pay</span>
        <input inputMode="numeric" aria-label="Amount to convert" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 6))} className="h-8 w-16 shrink-0 rounded-md border border-border bg-surface-2 text-center tabular-nums" />
        <select aria-label="From coin" value={from} onChange={(e) => setFrom(e.target.value as Coin)} className={sel}>
          {COINS.map((c) => (
            <option key={c} value={c}>
              {COIN_NAME[c]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="w-10 shrink-0 text-xs text-muted">Get</span>
        <b className="w-16 shrink-0 text-center tabular-nums">{got}</b>
        <select aria-label="To coin" value={to} onChange={(e) => setTo(e.target.value as Coin)} className={sel}>
          {COINS.map((c) => (
            <option key={c} value={c}>
              {COIN_NAME[c]}
            </option>
          ))}
        </select>
      </div>
      {left > 0 && n > 0 && <p className="text-xs text-muted">plus {left} copper left over</p>}
      <button
        type="button"
        disabled={!next}
        onClick={() => {
          if (next) setCoins(next);
          setAmount("");
        }}
        className="h-8 w-full rounded-md border border-border bg-surface-2 text-sm font-semibold disabled:opacity-50"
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
    <section aria-label="Inventory" className="flex min-h-0 flex-1 flex-col">
      <SideHead
        label="Inventory"
        right={
          <Link href={`${buildHref}#gear`} className="text-xs text-muted hover:underline">
            Edit
          </Link>
        }
      />
      {/* Card #585: a long pack scrolls here, so Quick notes and Add note stay in view. */}
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
        <div className="grid shrink-0 grid-cols-5 gap-1">
          {COINS.map((c) => (
            <CoinBox key={c} c={c} value={sheet.coins[c]} set={(n) => setCoins({ ...sheet.coins, [c]: Math.max(0, Math.min(999999, n)) })} />
          ))}
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted">
            Worth <b className="text-text tabular-nums">{total.toLocaleString(undefined, { maximumFractionDigits: 2 })} gp</b>
          </span>
          <button type="button" aria-expanded={calc} onClick={() => setCalc(!calc)} className="rounded-md border border-border bg-surface px-2 py-0.5 font-semibold hover:bg-surface-2">
            {calc ? "Close" : "Convert"}
          </button>
        </div>
        {calc && <Converter coins={sheet.coins} setCoins={setCoins} />}
        {sheet.gear.length ? (
          <ul className="flex flex-col rounded-lg border border-border bg-surface px-2 text-[13px]">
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
        <p className="text-xs text-muted">Attuned {sheet.attuned.filter(Boolean).length} of 3</p>
      </div>
    </section>
  );
}

// ---- Quick notes ---------------------------------------------------------------------------------

/** A game night can run past midnight, so "this session" = the last 12 hours, not the calendar day. */
const SESSION_MS = 12 * 60 * 60_000;
const inSession = (at: string) => Date.now() - new Date(at).getTime() < SESSION_MS;

/**
 * A notepad filling the rest of the left column (card #557). Add note (or Enter; Shift+Enter for
 * a new line) saves it to the Journal as a "Quick note"; the count top right links there.
 */
function QuickNotesBlock({ campaignId, notes, earlier, preview }: { campaignId?: string; notes: QuickNote[]; earlier: string; preview?: boolean }) {
  const [count, setCount] = useState(() => notes.filter((n) => inSession(n.at)).length);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  // Card #585: a DM previewing as the player can't write the player's journal, so say so up
  // front instead of pretending the note was added.
  const noSave = preview || !campaignId;
  const add = async () => {
    const body = text.trim();
    if (!body || busy || noSave) return;
    setBusy(true);
    const res = await addQuickNote(campaignId, body);
    setBusy(false);
    if (res.ok) {
      setCount((n) => n + 1);
      setText("");
      setMsg("Added to your Journal");
    } else setMsg(res.error.startsWith("Preview") ? "Preview: not saved" : res.error);
  };
  const journal = campaignId ? playHref(campaignId, "/journal") : "#";
  return (
    <section aria-label="Quick notes" className="flex shrink-0 flex-col">
      <SideHead
        label="Quick notes"
        right={
          <Link href={journal} className="inline-flex h-5 shrink-0 items-center gap-1 rounded-full border border-border bg-surface-2 px-2 text-[11px] leading-none font-semibold whitespace-nowrap text-muted hover:text-text" title="Notes from the last 12 hours. All your notes are in the Journal.">
            {count} recent
            <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 6h8M7 3l3 3-3 3" />
            </svg>
          </Link>
        }
      />
      <form
        className="flex flex-col gap-2 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        {noSave && (
          <p className="rounded-md border border-[color-mix(in_oklab,var(--gold)_45%,var(--border))] bg-surface px-2 py-1 text-xs leading-snug" role="note">
            Preview: notes save only when the player is signed in.
          </p>
        )}
        <textarea
          value={text}
          maxLength={2000}
          disabled={noSave}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void add();
            }
          }}
          aria-label="New quick note"
          placeholder="Names, debts, clues…"
          className="h-[113px] w-full resize-none rounded-md border border-[color-mix(in_oklab,var(--gold)_45%,var(--border))] px-3 py-0 text-[14px] leading-[28px] shadow-sm disabled:opacity-60"
          style={{ background: "repeating-linear-gradient(color-mix(in oklab, var(--gold) 10%, var(--surface)), color-mix(in oklab, var(--gold) 10%, var(--surface)) 27px, color-mix(in oklab, var(--gold) 35%, var(--border)) 28px)", backgroundAttachment: "local" }}
        />
        <div className="flex shrink-0 items-center justify-between gap-2">
          <span className="text-xs text-muted" role="status">
            {msg}
          </span>
          <button type="submit" disabled={!text.trim() || busy || noSave} className="h-8 shrink-0 rounded-md border border-border bg-surface px-3 text-xs font-semibold hover:bg-surface-2 disabled:opacity-50">
            Add note
          </button>
        </div>
        {earlier.trim() && (
          <details className="text-[13px]">
            <summary className="cursor-pointer text-xs font-semibold text-muted">Earlier notes</summary>
            <p className="mt-1 max-h-32 overflow-y-auto leading-snug whitespace-pre-line text-muted">{earlier}</p>
          </details>
        )}
      </form>
    </section>
  );
}
