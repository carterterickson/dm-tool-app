"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { button, buttonQuiet, card, input, select } from "@/components/ui/styles";
import type { TurnBudget, TurnCard, TurnOption } from "./aids";
import { useLive, type LiveProps } from "./sheet5e/live";
import { NONE, moveLeft, turnLeft, type Counted, type TurnState, type Used } from "./turn-math";
import { CONDITIONS, signed, type Derived } from "./sheet5e/derive";
import {
  heal,
  limitedFeatures,
  withSlot,
  setTemp,
  slotRows,
  takeDamage,
  type Limited,
} from "./sheet5e/limited";
import type { TurnSpell } from "./sheet5e/turn5e";
import type { Sheet5e } from "./sheet5e/types";

// The player's My turn (issue #415, card #496, layout A from card #533, reworked for card #558):
// the four boxes (Action, Bonus action, Reaction, Free) list every option; under them one
// "This turn" card keeps what's left and movement at the top and shows the picked option's rule
// in its own scroll area. Right: HP, the roleplay card and Rules. The DM, not the player, gives
// extra actions, so there are no +/- counters here. The turn is kept in this browser
// (localStorage); HP, uses and slots save to the sheet.

const BUDGETS: {
  key: TurnBudget;
  title: string;
  note: string;
  tone: string;
  soft: string;
}[] = [
  {
    key: "action",
    title: "Action",
    note: "Pick one",
    tone: "var(--accent)",
    soft: "var(--accent-soft)",
  },
  {
    key: "bonus",
    title: "Bonus action",
    note: "If you have one",
    tone: "var(--type-thing)",
    soft: "var(--type-thing-soft)",
  },
  {
    key: "reaction",
    title: "Reaction",
    note: "Any time, until your next turn",
    tone: "var(--type-place)",
    soft: "var(--type-place-soft)",
  },
  {
    key: "free",
    title: "Free",
    note: "No limit",
    tone: "var(--type-story)",
    soft: "var(--type-story-soft)",
  },
];
/** Options that are one of several moves: the box offers a button per move. */
const CHOICES: Record<string, string[]> = {
  "Cunning Action": ["Dash", "Disengage", "Hide"],
  "Patient Defense": ["Disengage", "Disengage + Dodge"],
  "Step of the Wind": ["Dash", "Dash + Disengage"],
};
/** Picks that cost nothing: the option's use is spent only on its "+" pick (Monk, 2024). */
const FREE_PICK = new Set(["Patient Defense", "Step of the Wind"]);
/** "DC 13 DEX save" reads "DEX save" in lists; the DC sits on the Save DC line (card #588). */
const shortCheck = (c: string) => c.replace(/^DC \S+ /, "");
const budgetOf = (k: TurnBudget) => BUDGETS.find((b) => b.key === k)!;
type Open =
  | { kind: "option"; budget: TurnBudget; option: TurnOption }
  | {
      kind: "spell";
      spell: TurnSpell;
      from?: { budget: TurnBudget; option: TurnOption };
    };

export function TurnBoard({
  storeKey,
  turn,
  speed,
  spells,
  slots,
  live,
  features = [],
  side,
  rules,
  heading,
  sub,
}: {
  /** localStorage key: one turn per character. */
  storeKey: string;
  turn: TurnCard;
  speed: number;
  spells: TurnSpell[];
  /** Old short sheets: the slots in words. */
  slots?: string;
  /** Full 5e sheets: HP, rests, uses and slots that save to the character. */
  live?: LiveProps;
  /** Old short sheets: feature lines. */
  features?: { name: string; what: string }[];
  /** Under the option boxes (roleplay card). */
  side?: ReactNode;
  /** Top right, beside concentration and conditions (the Rules dropdown). */
  rules?: ReactNode;
  /** The page title, top left. */
  heading?: ReactNode;
  /** The line under the title (class and level); Start a new turn sits beside it (card #588). */
  sub?: ReactNode;
}) {
  const [s, setS] = useState<TurnState>(NONE);
  const [open, setOpenState] = useState<Open | null>(null);
  const [shown, setShown] = useState<Open | null>(null);
  const boxRef = useRef<HTMLElement>(null);
  // Card #588: on a laptop This turn runs to the bottom of the window, never past it.
  const gridRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0);
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      // Room the page keeps under the grid: bottom padding, borders and margins of the grid and
      // its parents. Read from styles, not scrollHeight, so the grid's own overflow can't skew it.
      let below = 0;
      for (let n: HTMLElement | null = el; n && n !== document.body; n = n.parentElement) {
        const cs = getComputedStyle(n);
        below += parseFloat(cs.marginBottom) || 0;
        if (n !== el)
          below += (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
      }
      setFit(Math.floor(window.innerHeight - (r.top + window.scrollY) - below - 2));
    };
    measure();
    void document.fonts?.ready.then(measure);
    const head = el.previousElementSibling;
    const ro = new ResizeObserver(measure);
    if (head) ro.observe(head);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  // Second pass: take off any part that still hangs past the window bottom.
  useEffect(() => {
    const el = gridRef.current;
    if (!el || !fit) return;
    const over = Math.ceil(el.getBoundingClientRect().bottom - window.innerHeight);
    const scroll = Math.ceil(document.documentElement.scrollHeight - window.innerHeight);
    const cut = Math.max(over, scroll) + 1;
    if (cut > 1 && fit - cut >= 520) setFit(fit - cut);
  }, [fit]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { sheet, d, update, status } = useLive(live);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storeKey);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this browser after hydration
      if (raw) setS({ ...NONE, ...(JSON.parse(raw) as TurnState) });
    } catch {}
  }, [storeKey]);
  const [conc, setConc] = useState("");
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this browser after hydration
      setConc(localStorage.getItem(`${storeKey}-conc`) ?? "");
    } catch {}
  }, [storeKey]);
  const saveConc = (c: string) => {
    setConc(c);
    try {
      localStorage.setItem(`${storeKey}-conc`, c);
    } catch {}
  };
  const save = (next: TurnState) => {
    setS(next);
    try {
      localStorage.setItem(storeKey, JSON.stringify(next));
    } catch {}
  };
  const setOpen = (o: Open | null) => {
    setOpenState(o);
    if (o) setShown(o);
  };
  useEffect(() => {
    if (!open || !boxRef.current) return;
    scrollRef.current?.scrollTo({ top: 0 });
    const el = boxRef.current;
    const t = setTimeout(() => {
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.top > window.innerHeight * 0.6)
        el.scrollIntoView({
          block: "start",
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
        });
    }, 60);
    return () => clearTimeout(t);
  }, [open]);

  const { left } = turnLeft(turn, s);
  const move = moveLeft(speed, s);
  const canUse = (b: TurnBudget) => b === "free" || left[b] > 0;
  const limited = useMemo(() => (sheet && d ? limitedFeatures(sheet, d) : []), [sheet, d]);
  const limitedBy = (key?: string) => (key ? limited.find((f) => f.key === key) : undefined);

  const spend = (u: Used, sign: 1 | -1) => {
    if (!sheet || (!u.slot && !u.use)) return;
    const next = {
      ...sheet,
      uses: { ...sheet.uses },
      slotsUsed: u.slot
        ? withSlot(sheet.slotsUsed, u.slot, (sheet.slotsUsed[u.slot - 1] ?? 0) + sign)
        : sheet.slotsUsed,
    };
    if (u.use) next.uses[u.use] = Math.max(0, (next.uses[u.use] ?? 0) + sign * (u.n ?? 1));
    update(next);
  };
  const perform = (u: Used) => {
    const extra = { ...s.extra };
    for (const [k, n] of Object.entries(u.grants ?? {}))
      if (k !== "free") extra[k as Counted] += n ?? 0;
    save({ ...s, used: [...s.used, u], extra });
    spend(u, 1);
    // A concentration spell replaces the one you were holding.
    if (spells.some((x) => x.name === u.name && /concentration/i.test(x.duration)))
      saveConc(u.name);
    setOpen(null);
  };
  const undo = (i: number) => {
    const u = s.used[i];
    const extra = { ...s.extra };
    for (const [k, n] of Object.entries(u.grants ?? {}))
      if (k !== "free") extra[k as Counted] = Math.max(0, extra[k as Counted] - (n ?? 0));
    save({ ...s, used: s.used.filter((_, j) => j !== i), extra });
    spend(u, -1);
  };
  const isOpen = (o: TurnOption) => open?.kind === "option" && open.option.name === o.name;

  const helper =
    shown && open ? (
      <RuleBox
        key={shown.kind === "option" ? shown.option.name : shown.spell.name}
        open={shown}
        setOpen={setOpen}
        canUse={canUse}
        perform={perform}
        spells={spells}
        sheet={sheet}
        d={d}
        limitedBy={limitedBy}
      />
    ) : (
      <p className="m-auto max-w-xs py-10 text-center text-sm text-muted">
        Pick an option in the boxes above. Its rule shows here, with what to roll and a button to
        use it.
      </p>
    );

  const newTurn = (
    <button
      type="button"
      className={`${buttonQuiet} min-h-8 px-2.5 py-1 text-sm`}
      onClick={() => {
        save(NONE);
        setOpen(null);
      }}
      disabled={
        s.used.length === 0 && s.moved === 0 && Object.values(s.extra).every((n) => n === 0)
      }
    >
      Start a new turn
    </button>
  );

  // Layout A (Carter, card #533): the four boxes in one row (Action wider), the helper under them
  // with the turn tracker, and HP and Key features apart on the right. No rests here: nobody
  // rests mid-fight. The top right shows concentration and conditions.
  return (
    <>
      <div className="-mt-2 flex flex-wrap items-start justify-between gap-3 lg:flex-nowrap">
        <div className="flex shrink-0 flex-col gap-1">
          {heading}
          <div className="flex flex-wrap items-center gap-3">
            {sub}
            {newTurn}
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-start gap-2 lg:justify-end">
          <TurnCorner conc={conc} setConc={saveConc} sheet={sheet} update={update} />
          {rules}
        </div>
      </div>
      {/* Card #588: the option boxes and the roleplay card on the left (Action full width, the
          other three smaller under it); HP and This turn on the right, This turn down to the
          bottom of the window so nothing is cut off. */}
      <div
        ref={gridRef}
        style={{ "--fit": `${Math.max(520, fit)}px` } as CSSProperties}
        className="flex flex-col gap-3 lg:grid lg:h-[var(--fit)] lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]"
      >
        <div className="contents lg:flex lg:min-h-0 lg:min-w-0 lg:flex-col lg:gap-3">
          <div
            className="order-2 grid gap-3 sm:grid-cols-3 lg:order-none"
            aria-label="What you can do"
          >
            {BUDGETS.map((b) => {
              const items = turn[b.key];
              const spentAll = b.key !== "free" && left[b.key] <= 0;
              return (
                <section
                  key={b.key}
                  aria-label={b.title}
                  className={`${card} flex flex-col gap-2 border-t-4 p-3 ${b.key === "action" ? "sm:col-span-3" : ""}`}
                  style={{ borderTopColor: b.tone }}
                >
                  <header>
                    <div>
                      <h2 className="text-base font-semibold" style={{ color: b.tone }}>
                        {b.title}
                      </h2>
                      <p className="text-xs text-muted">{b.note}</p>
                    </div>
                  </header>
                  {items.length === 0 ? (
                    <p className="text-sm text-muted">
                      Nothing yet. Some spells and class features give you one.
                    </p>
                  ) : (
                    <ul
                      className={`grid gap-1 ${b.key === "action" ? "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4" : "grid-cols-1"} ${spentAll ? "opacity-55" : ""}`}
                    >
                      {items
                        .filter((o) => b.key === "action" || !o.spells)
                        .map((o) => {
                          const done = s.used.some(
                            (u) => u.budget === b.key && u.name.split(": ")[0] === o.name,
                          );
                          const lim = limitedBy(o.use);
                          return (
                            <li key={o.name}>
                              <button
                                type="button"
                                aria-expanded={isOpen(o)}
                                onClick={() =>
                                  setOpen(
                                    isOpen(o)
                                      ? null
                                      : {
                                          kind: "option",
                                          budget: b.key,
                                          option: o,
                                        },
                                  )
                                }
                                className={`flex min-h-11 w-full flex-col items-start justify-center rounded-md px-2 py-1 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent sm:min-h-9 ${isOpen(o) ? "ring-2 ring-inset" : ""}`}
                                style={{
                                  ...(done ? { background: b.soft } : {}),
                                  ...(isOpen(o) ? { ["--tw-ring-color" as string]: b.tone } : {}),
                                }}
                              >
                                <span className="text-sm leading-snug font-medium">
                                  {o.name}
                                  {o.tag && (
                                    <span className="ml-1 rounded-full bg-accent-soft px-1.5 py-0.5 text-[11px] font-normal">
                                      {o.tag}
                                    </span>
                                  )}
                                  {lim && (
                                    <span className="ml-1 text-[11px] font-normal text-muted tabular-nums">
                                      {lim.max - lim.used}/{lim.max}
                                    </span>
                                  )}
                                </span>
                                {o.hint && b.key !== "action" && (
                                  <span className="text-xs leading-snug text-muted">{o.hint}</span>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      {/* Card #533: bonus-action and reaction spells each get their own row. */}
                      {b.key !== "action" &&
                        items.some((o) => o.spells) &&
                        spells
                          .filter((x) => x.budget === b.key)
                          .map((sp) => {
                            const on = open?.kind === "spell" && open.spell.name === sp.name;
                            const done = s.used.some(
                              (u) => u.budget === b.key && u.name === sp.name,
                            );
                            return (
                              <li key={`spell-${sp.name}`}>
                                <button
                                  type="button"
                                  aria-expanded={on}
                                  onClick={() => setOpen(on ? null : { kind: "spell", spell: sp })}
                                  className={`flex min-h-11 w-full flex-col items-start justify-center rounded-md px-2 py-1 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent sm:min-h-9 ${on ? "ring-2 ring-inset" : ""}`}
                                  style={{
                                    ...(done ? { background: b.soft } : {}),
                                    ...(on
                                      ? {
                                          ["--tw-ring-color" as string]: b.tone,
                                        }
                                      : {}),
                                  }}
                                >
                                  <span className="text-sm leading-snug font-medium">
                                    {sp.name}
                                  </span>
                                  <span className="text-xs leading-snug text-muted">
                                    {sp.level === 0 ? "Cantrip" : `Level ${sp.level} spell`}
                                    {sp.check ? ` · ${shortCheck(sp.check)}` : ""}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
          {side && (
            <div className="order-4 lg:order-none lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:rounded-lg">
              {side}
            </div>
          )}
        </div>
        <div className="contents lg:flex lg:min-h-0 lg:min-w-0 lg:flex-col lg:gap-3">
          {sheet && d && (
            <div className="order-1 lg:order-none">
              <HpCard sheet={sheet} d={d} update={update} status={status} />
            </div>
          )}
          <section
            ref={boxRef}
            aria-label="This turn"
            className="order-3 flex min-w-0 scroll-mt-4 flex-col overflow-hidden lg:order-none rounded-lg border border-border bg-surface lg:min-h-0 lg:flex-1"
          >
            <div className="flex flex-col gap-2 border-b border-border px-4 pt-3 pb-3">
              <h2 className="text-base font-semibold">This turn</h2>
              <div className="flex flex-wrap gap-1.5" aria-label="Left this turn">
                {(["action", "bonus", "reaction"] as const).map((k) => (
                  <span
                    key={k}
                    aria-label={`${budgetOf(k).title}: ${Math.max(0, left[k])} left`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-0.5 text-sm"
                    style={{
                      background: left[k] > 0 ? budgetOf(k).soft : undefined,
                    }}
                  >
                    <span
                      className="size-2.5 rounded-sm"
                      style={{ background: budgetOf(k).tone }}
                      aria-hidden="true"
                    />
                    <span className={left[k] > 0 ? "font-medium" : "text-muted line-through"}>
                      {budgetOf(k).title}
                    </span>
                    <span className="text-muted tabular-nums">{Math.max(0, left[k])} left</span>
                  </span>
                ))}
              </div>
            </div>
            {/* Movement sits in its own band, apart from what's left this turn (card #588). */}
            <div className="flex flex-col gap-2 border-b border-border bg-surface-2 px-4 py-3">
              <div
                aria-label="Movement"
                role="group"
                className="flex flex-wrap items-center gap-x-3 gap-y-2"
              >
                <h3 className="text-sm font-semibold">Movement</h3>
                <div
                  className="h-2 min-w-24 flex-1 overflow-hidden rounded-full bg-surface-2"
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full bg-accent transition-[width] motion-reduce:transition-none"
                    style={{
                      width: `${move.max ? (move.moved / move.max) * 100 : 0}%`,
                    }}
                  />
                </div>
                <span aria-live="polite" className="text-sm tabular-nums">
                  <b>{move.left} ft</b> left of {move.max}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    aria-label="Moved 5 feet less"
                    className={`${buttonQuiet} min-w-11 px-2`}
                    disabled={s.moved <= 0}
                    onClick={() => save({ ...s, moved: Math.max(0, s.moved - 5) })}
                  >
                    −5
                  </button>
                  {[5, 10, 30].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-label={`Moved ${n} feet`}
                      className={`${buttonQuiet} min-w-11 px-2`}
                      disabled={move.left <= 0}
                      onClick={() => save({ ...s, moved: Math.min(move.max, s.moved + n) })}
                    >
                      +{n}
                    </button>
                  ))}
                </div>
              </div>
              {s.used.length > 0 && (
                <ol className="flex flex-wrap gap-1.5" aria-label="Used this turn">
                  {s.used.map((u, i) => (
                    <li
                      key={`${u.name}-${i}`}
                      className="inline-flex items-center gap-1.5 rounded-md border border-border py-0.5 pr-0.5 pl-2 text-sm"
                    >
                      <span
                        className="size-2 shrink-0 rounded-sm"
                        style={{ background: budgetOf(u.budget).tone }}
                        aria-hidden="true"
                      />
                      <span className="sr-only">{budgetOf(u.budget).title}:</span>
                      <span className="font-medium">{u.name}</span>
                      {u.slot && <span className="text-xs text-muted">level {u.slot} slot</span>}
                      <button
                        type="button"
                        onClick={() => undo(i)}
                        className="rounded px-1.5 py-0.5 text-xs text-muted hover:bg-surface-2"
                        aria-label={`Undo ${u.name}`}
                      >
                        Undo
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </div>
            <div
              ref={scrollRef}
              className="flex min-h-48 flex-1 flex-col p-4 lg:min-h-0 lg:overflow-y-auto"
            >
              {helper}
            </div>
          </section>
          {!sheet && features.length > 0 && (
            <section aria-label="Key features" className={`${card} flex flex-col gap-2`}>
              <h2 className="text-base font-semibold">Key features</h2>
              <ul className="flex flex-col gap-1.5">
                {features.map((f) => (
                  <li key={f.name} className="text-sm leading-snug">
                    <span className="font-medium">{f.name}</span>
                    {f.what && <span className="block text-muted">{f.what}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!sheet && (spells.length > 0 || slots) && (
            <SpellsCard
              spells={spells}
              slots={slots}
              sheet={sheet}
              d={d}
              update={update}
              onOpen={(sp) => setOpen({ kind: "spell", spell: sp })}
              openName={open?.kind === "spell" ? open.spell.name : ""}
            />
          )}
        </div>
      </div>
    </>
  );
}

// ---- The rule box under the cards -------------------------------------------------------

function RuleBox({
  open,
  setOpen,
  canUse,
  perform,
  spells,
  sheet,
  d,
  limitedBy,
}: {
  open: Open;
  setOpen: (o: Open | null) => void;
  canUse: (b: TurnBudget) => boolean;
  perform: (u: Used) => void;
  spells: TurnSpell[];
  sheet: Sheet5e | null;
  d: Derived | null;
  limitedBy: (key?: string) => Limited | undefined;
}) {
  const [amount, setAmount] = useState(1);
  const budget = open.kind === "option" ? open.budget : open.spell.budget;
  const b = budgetOf(budget);
  const none = !canUse(budget);
  const noneLabel = `No ${b.title.toLowerCase()} left`;
  const close = (
    <button
      type="button"
      onClick={() => setOpen(null)}
      className="grid size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2"
      aria-label="Close"
    >
      ✕
    </button>
  );

  if (open.kind === "spell")
    return (
      <SpellBox
        key={open.spell.name}
        open={open}
        b={b}
        none={none}
        noneLabel={noneLabel}
        close={close}
        setOpen={setOpen}
        perform={perform}
        sheet={sheet}
        d={d}
        limitedBy={limitedBy}
      />
    );

  const o = open.option;
  const lim = limitedBy(o.use);
  const spent = !!lim && lim.used >= lim.max && !FREE_PICK.has(o.name);
  const leftOf = lim ? lim.max - lim.used : 0;
  const list = o.spells ? spells.filter((x) => x.budget === o.spells) : [];
  return (
    <section
      aria-label={`${o.name} rule`}
      className="flex flex-col gap-3 border-l-4 pl-3"
      style={{ borderLeftColor: b.tone }}
    >
      <header className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-bold tracking-wide uppercase" style={{ color: b.tone }}>
            {b.title}
            {o.tag ? ` · ${o.tag}` : ""}
          </p>
          <h2 className="text-lg font-semibold">{o.name}</h2>
        </div>
        {close}
      </header>
      <p className="max-w-prose text-base leading-relaxed">{o.what}</p>
      {o.rows && o.rows.length > 0 && (
        <ul
          className="flex flex-col gap-1 rounded-md bg-surface-2 p-2.5 text-sm tabular-nums"
          aria-label="What to roll"
        >
          {o.rows.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
      {o.extra && <p className="text-sm text-muted">{o.extra}</p>}
      {lim && (
        <p className="text-sm">
          <b className="tabular-nums">
            {leftOf} of {lim.max}
          </b>{" "}
          {lim.pool ? "points" : "uses"} left · back on a{" "}
          {lim.reset === "short" ? "short or long" : "long"} rest
        </p>
      )}
      {lim?.pool && o.name === "Lay on Hands" && (
        <label className="flex items-center gap-2 text-sm">
          Points to spend
          <input
            type="number"
            min={1}
            max={Math.max(1, leftOf)}
            value={amount}
            onChange={(e) =>
              setAmount(Math.max(1, Math.min(leftOf || 1, Math.floor(Number(e.target.value)) || 1)))
            }
            className={`${input} w-20`}
          />
        </label>
      )}
      {o.spells && (
        <SpellPicker
          spells={list}
          sheet={sheet}
          d={d}
          limitedBy={limitedBy}
          canUse={canUse}
          perform={perform}
          details={(sp) => setOpen({ kind: "spell", spell: sp, from: open })}
        />
      )}
      {!o.spells && (
        <div className="flex flex-wrap justify-end gap-2">
          {(CHOICES[o.name] ?? [null]).map((pick) => (
            <button
              key={pick ?? "do"}
              type="button"
              className={button}
              disabled={
                none || spent || (FREE_PICK.has(o.name) && !!pick?.includes("+") && leftOf <= 0)
              }
              onClick={() =>
                perform({
                  budget,
                  name: pick ? `${o.name}: ${pick}` : o.name,
                  dash: pick ? pick.startsWith("Dash") : o.dash,
                  use: FREE_PICK.has(o.name) && !pick?.includes("+") ? undefined : o.use,
                  n: lim?.pool && o.name === "Lay on Hands" ? amount : undefined,
                  grants: o.grants,
                })
              }
            >
              {none
                ? noneLabel
                : spent
                  ? "None left"
                  : pick
                    ? `${pick} (perform)`
                    : "Perform this action"}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function SpellBox({
  open,
  b,
  none,
  noneLabel,
  close,
  setOpen,
  perform,
  sheet,
  d,
  limitedBy,
}: {
  open: Extract<Open, { kind: "spell" }>;
  b: (typeof BUDGETS)[number];
  none: boolean;
  noneLabel: string;
  close: ReactNode;
  setOpen: (o: Open | null) => void;
  perform: (u: Used) => void;
  sheet: Sheet5e | null;
  d: Derived | null;
  limitedBy: (key?: string) => Limited | undefined;
}) {
  const sp = open.spell;
  // Which slot to spend: free cast first if there is one, then the lowest slot that fits.
  const rows = sheet && d ? slotRows(sheet, d).filter((r) => r.level >= sp.level) : [];
  const free = limitedBy(sp.freeKey);
  const freeLeft = !!free && free.used < free.max;
  const firstSlot = rows.find((r) => r.used < r.max)?.level;
  const fallback = freeLeft ? "free" : firstSlot ? String(firstSlot) : "";
  const [picked, setCost] = useState<string>(fallback);
  // The box stays mounted while closed, so the pick can go stale after a cast or a rest:
  // use it only while that slot or free cast is still there.
  const stillThere = (c: string) =>
    c === "free" ? freeLeft : rows.some((r) => String(r.level) === c && r.used < r.max);
  const cost = picked && stillThere(picked) ? picked : fallback;
  const leveled = sp.level > 0;
  const tracked = leveled && !!sheet;
  const noCost = tracked && !cost;
  const facts = [
    ["Casting time", sp.time],
    ["Range", sp.range],
    ["Area", sp.area],
    ["Components", sp.components],
    ["Duration", sp.duration],
  ].filter(([, v]) => v);
  return (
    <section
      aria-label={`${sp.name} spell`}
      className="flex flex-col gap-3 border-l-4 pl-3"
      style={{ borderLeftColor: b.tone }}
    >
      <header className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-bold tracking-wide uppercase" style={{ color: b.tone }}>
            {b.title} · {sp.level === 0 ? "Cantrip" : `Level ${sp.level} spell`}
            {sp.ritual ? " · Ritual" : ""}
          </p>
          <h2 className="text-lg font-semibold">{sp.name}</h2>
          {sp.source && <p className="text-xs text-muted">{sp.source}</p>}
        </div>
        <div className="flex items-center gap-1">
          {open.from && (
            <button
              type="button"
              className="rounded-md px-2 py-1.5 text-sm text-muted hover:bg-surface-2"
              onClick={() => setOpen({ kind: "option", ...open.from! })}
            >
              ← {open.from.option.name}
            </button>
          )}
          {close}
        </div>
      </header>
      {(sp.check || sp.roll) && (
        <p className="flex flex-wrap gap-2" aria-label="What to roll">
          {sp.check && (
            <span className="rounded-md bg-surface-2 px-2.5 py-1 text-sm font-semibold tabular-nums">
              {sp.check}
            </span>
          )}
          {sp.roll && (
            <span className="rounded-md bg-surface-2 px-2.5 py-1 text-sm font-semibold tabular-nums">
              {sp.roll}
            </span>
          )}
        </p>
      )}
      {facts.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">{k}</dt>
              <dd className="leading-snug">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="max-w-prose text-sm leading-relaxed">{sp.text}</p>
      {sp.higher && <p className="max-w-prose text-sm leading-relaxed text-muted">{sp.higher}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {tracked && (
          <label className="mr-auto flex items-center gap-2 text-sm">
            <span className="text-muted">Spend</span>
            <select
              className={`${select} w-auto`}
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              aria-label="Slot to spend"
            >
              {!freeLeft && !firstSlot && <option value="">No slots left</option>}
              {freeLeft && <option value="free">Free cast ({free!.max - free!.used} left)</option>}
              {rows.map((r) => (
                <option key={r.level} value={String(r.level)} disabled={r.used >= r.max}>
                  Level {r.level} slot ({r.max - r.used} of {r.max} left)
                </option>
              ))}
            </select>
          </label>
        )}
        {!leveled && <span className="mr-auto text-sm text-muted">Cantrip: no slot needed</span>}
        <button
          type="button"
          className={button}
          disabled={none || noCost}
          onClick={() =>
            perform({
              budget: sp.budget,
              name: sp.name,
              ...(tracked ? (cost === "free" ? { use: sp.freeKey } : { slot: Number(cost) }) : {}),
            })
          }
        >
          {none ? noneLabel : noCost ? "No slots left" : "Perform this action"}
        </button>
      </div>
    </section>
  );
}

// ---- HP and rests --------------------------------------------------------------------------

function HpCard({
  sheet,
  d,
  update,
  status,
}: {
  sheet: Sheet5e;
  d: Derived;
  update: (s: Sheet5e) => void;
  status: string;
}) {
  const [amount, setAmount] = useState("");
  const n = Math.max(0, Math.min(999, Number.parseInt(amount, 10) || 0));
  const pct = d.hpMax ? Math.round((d.hp / d.hpMax) * 100) : 0;
  const tone = pct <= 25 ? "var(--bad)" : pct <= 50 ? "var(--warn)" : "var(--good)";
  const apply = (next: Sheet5e) => {
    update(next);
    setAmount("");
  };
  return (
    <section aria-label="Hit points" className={`${card} flex flex-col gap-3`}>
      <header className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">HP</h2>
        <span className="text-xs text-muted" aria-live="polite">
          {status}
        </span>
        <span
          className="ml-auto rounded-md border border-border px-2 py-0.5 text-sm"
          title="Armor class: what an attack must hit"
        >
          AC <b className="tabular-nums">{d.ac}</b>
        </span>
      </header>
      <div className="flex items-end justify-between gap-3">
        <p className="leading-none" aria-label={`${d.hp} of ${d.hpMax} hit points`}>
          <span className="text-4xl font-semibold tabular-nums">{d.hp}</span>
          <span className="text-lg text-muted tabular-nums"> / {d.hpMax}</span>
        </p>
        <p className="text-right text-sm leading-tight">
          <span className="block text-[11px] font-semibold tracking-wide text-muted uppercase">
            Temp
          </span>
          <span className="text-xl font-semibold tabular-nums">{sheet.temp}</span>
        </p>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
        <div
          className="h-full rounded-full transition-[width] motion-reduce:transition-none"
          style={{ width: `${pct}%`, background: tone }}
        />
      </div>
      <div className="flex gap-2">
        <label className="sr-only" htmlFor="hp-amount">
          Amount
        </label>
        <input
          id="hp-amount"
          inputMode="numeric"
          className={`${input} w-20 text-center tabular-nums`}
          placeholder="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 3))}
        />
        <button
          type="button"
          className={`${buttonQuiet} flex-1 px-2`}
          disabled={!n}
          onClick={() => apply(takeDamage(sheet, d, n))}
        >
          Damage
        </button>
        <button
          type="button"
          className={`${buttonQuiet} flex-1 px-2`}
          disabled={!n}
          onClick={() => apply(heal(sheet, d, n))}
        >
          Heal
        </button>
        <button
          type="button"
          className={`${buttonQuiet} flex-1 px-2`}
          disabled={!n}
          onClick={() => apply(setTemp(sheet, n))}
        >
          Temp
        </button>
      </div>
      {d.hp === 0 && (
        <div
          className="flex flex-col gap-1.5 rounded-md border border-[var(--bad)] p-2.5 text-sm"
          role="group"
          aria-label="Death saves"
        >
          <p className="font-medium">
            Down! Roll a death save each turn (10 or more is a success).
          </p>
          {(["ok", "fail"] as const).map((k) => (
            <div key={k} className="flex items-center gap-2">
              <span className="w-20 text-muted">{k === "ok" ? "Successes" : "Failures"}</span>
              {[0, 1, 2].map((i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`${k === "ok" ? "Success" : "Failure"} ${i + 1}`}
                  aria-pressed={sheet.death[k] > i}
                  onClick={() =>
                    update({
                      ...sheet,
                      death: {
                        ...sheet.death,
                        [k]: sheet.death[k] > i ? i : i + 1,
                      },
                    })
                  }
                  className="size-7 rounded-full border-2"
                  style={{
                    borderColor: k === "ok" ? "var(--good)" : "var(--bad)",
                    background:
                      sheet.death[k] > i ? (k === "ok" ? "var(--good)" : "var(--bad)") : undefined,
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ---- Key features ------------------------------------------------------------------------------

function SpellsCard({
  spells,
  slots,
  sheet,
  d,
  update,
  onOpen,
  openName,
}: {
  spells: TurnSpell[];
  slots?: string;
  sheet: Sheet5e | null;
  d: Derived | null;
  update: (s: Sheet5e) => void;
  onOpen: (sp: TurnSpell) => void;
  openName: string;
}) {
  const rows = sheet && d ? slotRows(sheet, d) : [];
  const levels = [...new Set(spells.map((x) => x.level))].sort((a, b) => a - b);
  const toggleSlot = (level: number, i: number, used: number) => {
    if (!sheet) return;
    update({
      ...sheet,
      slotsUsed: withSlot(sheet.slotsUsed, level, used > i ? i : i + 1),
    });
  };
  return (
    <section aria-label="Spells" className={`${card} order-4 flex flex-col gap-3 lg:order-none`}>
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">Spells</h2>
        {d?.spell && (
          <span className="text-sm text-muted">
            Save DC <b className="text-text">{d.spell.dc}</b> · Attack{" "}
            <b className="text-text">{signed(d.spell.attack)}</b>
          </span>
        )}
        {!d && slots && <span className="text-sm text-muted">Slots: {slots}</span>}
      </header>
      {rows.length > 0 && (
        <div className="flex flex-col gap-1.5" aria-label="Spell slots">
          {rows.map((r) => (
            <div key={r.level} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="w-28 text-muted">
                {d?.pact ? `Pact slots (lvl ${r.level})` : `Level ${r.level}`}
              </span>
              {Array.from({ length: r.max }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Level ${r.level} slot ${i + 1}`}
                  aria-pressed={i < r.used}
                  title={i < r.used ? "Spent (tap to get it back)" : "Ready (tap to spend)"}
                  onClick={() => toggleSlot(r.level, i, r.used)}
                  className="size-6 rounded-full border-2 border-accent"
                  style={{
                    background: i < r.used ? "transparent" : "var(--accent)",
                    opacity: i < r.used ? 0.5 : 1,
                  }}
                />
              ))}
              <span className="text-xs text-muted tabular-nums">
                {r.max - r.used} of {r.max} left
              </span>
            </div>
          ))}
        </div>
      )}
      {levels.map((lv) => (
        <div key={lv} className="flex flex-col gap-0.5">
          <h3 className="text-[11px] font-semibold tracking-wide text-muted uppercase">
            {lv === 0 ? "Cantrips" : `Level ${lv}`}
          </h3>
          <ul className="flex flex-col">
            {spells
              .filter((x) => x.level === lv)
              .map((sp) => (
                <li key={sp.name}>
                  <button
                    type="button"
                    aria-expanded={openName === sp.name}
                    onClick={() => onOpen(sp)}
                    className="flex min-h-11 w-full items-center gap-2 rounded-md px-1.5 text-left hover:bg-surface-2 sm:min-h-9"
                    style={openName === sp.name ? { background: "var(--accent-soft)" } : undefined}
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-sm"
                      style={{ background: budgetOf(sp.budget).tone }}
                      title={budgetOf(sp.budget).title}
                      aria-hidden="true"
                    />
                    <span className="text-sm font-medium">{sp.name}</span>
                    <span className="ml-auto truncate text-xs text-muted tabular-nums">
                      {[sp.check && shortCheck(sp.check), sp.roll].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** Rules, one term at a time from a grouped dropdown (issue #415; groups from card #558). */
export function RulesWords({
  words,
}: {
  words: { group: string; term: string; what: string; example: string }[];
}) {
  const [pick, setPick] = useState("");
  const w = words.find((x) => x.term === pick);
  const groups = [...new Set(words.map((x) => x.group))];
  // Card #588: a compact bar beside concentration and conditions; the rule opens under it.
  return (
    <section
      aria-label="Rules"
      className="relative flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm"
    >
      <h2 className="text-[11px] font-bold tracking-wide text-muted uppercase">Rules</h2>
      <label className="sr-only" htmlFor="rules-word">
        Pick a rule
      </label>
      <select
        id="rules-word"
        className="max-w-48 rounded-md border border-border bg-surface px-1 py-0.5 text-xs"
        value={pick}
        onChange={(e) => setPick(e.target.value)}
      >
        <option value="">Look up a rule…</option>
        {groups.map((g) => (
          <optgroup key={g} label={g}>
            {words
              .filter((x) => x.group === g)
              .map((x) => (
                <option key={x.term} value={x.term}>
                  {x.term}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      {w && (
        <div
          className="absolute top-full left-0 z-30 lg:right-0 lg:left-auto mt-1 w-80 max-w-[90vw] rounded-lg border border-border border-l-[3px] border-l-[var(--gold)] bg-surface p-3 text-sm leading-relaxed shadow-lg"
          aria-live="polite"
        >
          <div className="flex items-start justify-between gap-2">
            <p>
              <b>{w.term}</b> · {w.what}
            </p>
            <button
              type="button"
              onClick={() => setPick("")}
              aria-label="Close rule"
              className="text-muted hover:text-text"
            >
              ✕
            </button>
          </div>
          <p className="text-muted">Example: {w.example}</p>
        </div>
      )}
    </section>
  );
}

// ---- Layout A (card #533): spell picker, the helper's guide and the corner -------------------

/** The cheapest way to cast now: a free cast, else the lowest slot that fits (pure). */
export function castCost(
  sp: TurnSpell,
  sheet: Sheet5e | null,
  d: Derived | null,
  limitedBy: (key?: string) => Limited | undefined,
): { slot?: number; use?: string } | null {
  if (sp.level === 0 || !sheet || !d) return {};
  const free = limitedBy(sp.freeKey);
  if (free && free.used < free.max) return { use: sp.freeKey };
  const row = slotRows(sheet, d).find((r) => r.level >= sp.level && r.used < r.max);
  return row ? { slot: row.level } : null;
}

const USE_AS: Record<TurnBudget, string> = {
  action: "Use as action",
  bonus: "Use as bonus action",
  reaction: "Use as reaction",
  free: "Use",
};

/**
 * The spells this character can cast right now, by level, each section folding away, with its
 * slots shown as dots and a "Use as action" button per spell (Carter, card #533).
 */
function SpellPicker({
  spells,
  sheet,
  d,
  limitedBy,
  canUse,
  perform,
  details,
}: {
  spells: TurnSpell[];
  sheet: Sheet5e | null;
  d: Derived | null;
  limitedBy: (key?: string) => Limited | undefined;
  canUse: (b: TurnBudget) => boolean;
  perform: (u: Used) => void;
  details: (sp: TurnSpell) => void;
}) {
  const rows = sheet && d ? slotRows(sheet, d) : [];
  const levels = [...new Set(spells.map((x) => x.level))].sort((a, b) => a - b);
  if (!spells.length)
    return (
      <p className="text-sm text-muted">No spells for this yet. Add them on the Character tab.</p>
    );
  return (
    <div className="flex flex-col gap-2">
      {d?.spell && (
        <p className="text-sm text-muted">
          Save DC <b className="text-text tabular-nums">{d.spell.dc}</b> · Spell attack{" "}
          <b className="text-text tabular-nums">{signed(d.spell.attack)}</b>
        </p>
      )}
      {levels.map((lv) => {
        // Pact magic has one slot level for every spell: show those slots on each section.
        const r =
          lv === 0
            ? undefined
            : (rows.find((x) => x.level === lv) ??
              (d?.pact ? rows.find((x) => x.level >= lv) : undefined));
        const list = spells.filter((x) => x.level === lv);
        return (
          <details key={lv} open className="group rounded-lg border border-border">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs font-bold tracking-wide text-muted uppercase">
              <span
                className="transition-transform group-open:rotate-90 motion-reduce:transition-none"
                aria-hidden="true"
              >
                ›
              </span>
              {lv === 0 ? "Cantrips (no slot)" : `Level ${lv}`}
              {r && (
                <span
                  className="ml-auto flex items-center gap-1 normal-case"
                  aria-label={`${r.max - r.used} of ${r.max} level ${r.level} slots left`}
                >
                  {Array.from({ length: r.max }, (_, i) => (
                    <span
                      key={i}
                      className="size-2.5 rounded-full border-[1.5px] border-accent"
                      style={{
                        background: i < r.max - r.used ? "var(--accent)" : "transparent",
                      }}
                      aria-hidden="true"
                    />
                  ))}
                  <span className="ml-1 tracking-normal tabular-nums">{r.max - r.used} left</span>
                </span>
              )}
            </summary>
            <ul className="flex flex-col border-t border-border">
              {list.map((sp) => {
                const cost = castCost(sp, sheet, d, limitedBy);
                const ok = canUse(sp.budget) && !!cost;
                return (
                  <li
                    key={sp.name}
                    className="flex items-center gap-2 border-t border-border px-3 py-2 first:border-t-0"
                  >
                    <button
                      type="button"
                      onClick={() => details(sp)}
                      className="min-w-0 flex-1 text-left hover:underline"
                    >
                      <span className="block text-sm font-semibold">{sp.name}</span>
                      <span className="block truncate text-xs text-muted tabular-nums">
                        {[
                          sp.range,
                          sp.check && shortCheck(sp.check),
                          sp.roll,
                          /concentration/i.test(sp.duration) ? "concentration" : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={!ok}
                      aria-label={`${USE_AS[sp.budget]}: ${sp.name}`}
                      title={
                        !cost
                          ? "No slots left"
                          : !canUse(sp.budget)
                            ? "None left this turn"
                            : cost.use
                              ? "Uses the free cast"
                              : cost.slot
                                ? `Spends a level ${cost.slot} slot`
                                : "No slot needed"
                      }
                      onClick={() => cost && perform({ budget: sp.budget, name: sp.name, ...cost })}
                      className={`${buttonQuiet} shrink-0 px-3 whitespace-nowrap`}
                    >
                      {USE_AS[sp.budget]}
                    </button>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </div>
  );
}

/**
 * Top right of My turn (card #533, in place of the AC/HP/Speed tiles): what you're concentrating
 * on and your conditions, the two things that change your turn and are easy to forget.
 */
function TurnCorner({
  conc,
  setConc,
  sheet,
  update,
}: {
  conc: string;
  setConc: (c: string) => void;
  sheet: Sheet5e | null;
  update: (s: Sheet5e) => void;
}) {
  return (
    <section
      aria-label="Concentration and conditions"
      className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm"
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="text-[11px] font-bold tracking-wide text-muted uppercase">
          Concentrating
        </span>
        {conc ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 font-semibold">
            {conc}
            <button
              type="button"
              onClick={() => setConc("")}
              aria-label={`Stop concentrating on ${conc}`}
              className="text-muted hover:text-text"
            >
              ×
            </button>
          </span>
        ) : (
          <span className="text-muted">Nothing</span>
        )}
      </div>
      {sheet && (
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold tracking-wide text-muted uppercase">
            Conditions
          </span>
          {sheet.conditions.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() =>
                update({
                  ...sheet,
                  conditions: sheet.conditions.filter((x) => x !== c),
                })
              }
              className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold"
              aria-label={`Remove ${c}`}
            >
              {c} ×
            </button>
          ))}
          <select
            value=""
            aria-label="Add a condition"
            onChange={(e) =>
              e.target.value &&
              update({
                ...sheet,
                conditions: [...sheet.conditions, e.target.value],
              })
            }
            className="rounded-md border border-border bg-surface px-1 py-0.5 text-xs"
          >
            <option value="">{sheet.conditions.length ? "Add…" : "None · add…"}</option>
            {CONDITIONS.filter((c) => !sheet.conditions.includes(c)).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
      )}
    </section>
  );
}
