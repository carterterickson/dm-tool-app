"use client";

import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { button, buttonQuiet, card, select } from "@/components/ui/styles";
import type { TurnBudget, TurnCard, TurnOption } from "./aids";

// The player's My turn board (issue #415, Carter's layout, Dec 9): four cards (Action, Bonus
// action, Reaction, Free) with how many are left and the options as short names. Tapping one
// opens the rule with a "Use it" button; the turn tracker under the cards lists what the player
// used this turn, so they always know what's left. Kept in this browser only (localStorage).

type Counted = Exclude<TurnBudget, "free">;
type Used = { budget: TurnBudget; name: string };
export type TurnState = { used: Used[]; extra: Record<Counted, number>; moved: number };

const NONE: TurnState = { used: [], extra: { action: 0, bonus: 0, reaction: 0 }, moved: 0 };

const BUDGETS: { key: TurnBudget; title: string; note: string; tone: string; soft: string }[] = [
  { key: "action", title: "Action", note: "Pick one", tone: "var(--accent)", soft: "var(--accent-soft)" },
  { key: "bonus", title: "Bonus action", note: "If you have one", tone: "var(--type-thing)", soft: "var(--type-thing-soft)" },
  { key: "reaction", title: "Reaction", note: "Any time, until your next turn", tone: "var(--type-place)", soft: "var(--type-place-soft)" },
  { key: "free", title: "Free", note: "No limit", tone: "var(--type-story)", soft: "var(--type-story-soft)" },
];
/** Options that are one of several moves: the sheet offers a button per move. */
const CHOICES: Record<string, string[]> = { "Cunning Action": ["Dash", "Disengage", "Hide"] };
const budgetOf = (k: TurnBudget) => BUDGETS.find((b) => b.key === k)!;

/** What's left of each budget, after uses and any extras (pure, for tests). */
export function turnLeft(t: Pick<TurnCard, "uses">, s: TurnState) {
  const left = { action: 0, bonus: 0, reaction: 0 } as Record<Counted, number>;
  for (const k of ["action", "bonus", "reaction"] as const) {
    left[k] = t.uses[k] + s.extra[k] - s.used.filter((u) => u.budget === k).length;
  }
  return { left };
}

export type SpellPick = { name: string; level: number | null; line: string };

export function TurnBoard({
  storeKey,
  turn,
  speed,
  spells,
  slots,
}: {
  /** localStorage key: one turn per character. */
  storeKey: string;
  turn: TurnCard;
  speed: number;
  spells: SpellPick[];
  slots: string;
}) {
  const [s, setS] = useState<TurnState>(NONE);
  const [open, setOpen] = useState<{ budget: TurnBudget; option: TurnOption } | null>(null);
  const [spell, setSpell] = useState<SpellPick | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storeKey);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this browser after hydration
      if (raw) setS({ ...NONE, ...(JSON.parse(raw) as TurnState) });
    } catch {}
  }, [storeKey]);
  const save = (next: TurnState) => {
    setS(next);
    try {
      localStorage.setItem(storeKey, JSON.stringify(next));
    } catch {}
  };

  const { left } = turnLeft(turn, s);
  const canUse = (b: TurnBudget) => b === "free" || left[b] > 0;
  const use = (budget: TurnBudget, name: string, grants?: TurnOption["grants"]) => {
    const extra = { ...s.extra };
    for (const [k, n] of Object.entries(grants ?? {})) if (k !== "free") extra[k as Counted] += n ?? 0;
    save({ ...s, used: [...s.used, { budget, name }], extra });
  };
  const undo = (i: number) => {
    const u = s.used[i];
    const opt = turn[u.budget].find((o) => o.name === u.name.split(": ")[0]);
    const extra = { ...s.extra };
    for (const [k, n] of Object.entries(opt?.grants ?? {})) if (k !== "free") extra[k as Counted] = Math.max(0, extra[k as Counted] - (n ?? 0));
    save({ ...s, used: s.used.filter((_, j) => j !== i), extra });
  };
  // Dash (or a rogue's Cunning Action used to Dash) gives your speed again.
  const dashes = s.used.filter((u) => u.name === "Dash" || u.name.endsWith(": Dash")).length;
  const moveMax = speed * (1 + dashes);

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="What you can do">
        {BUDGETS.map((b) => {
          const items = turn[b.key];
          const total = b.key === "free" ? null : turn.uses[b.key] + s.extra[b.key];
          const l = b.key === "free" ? null : left[b.key];
          return (
            <section
              key={b.key}
              aria-label={b.title}
              className={`${card} flex flex-col gap-2 border-t-4 p-3`}
              style={{ borderTopColor: b.tone }}
            >
              <header className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold" style={{ color: b.tone }}>
                    {b.title}
                  </h2>
                  <p className="text-xs text-muted">{b.note}</p>
                </div>
                <p
                  className="flex shrink-0 flex-col items-end leading-none"
                  aria-label={l === null ? "No limit" : `${l} of ${total} left`}
                >
                  <span className="text-2xl font-semibold tabular-nums" style={{ color: l === 0 ? "var(--text-muted)" : b.tone }}>
                    {l === null ? "∞" : l}
                  </span>
                  <span className="mt-1 text-[11px] font-medium text-muted">{l === null ? "no limit" : `of ${total} left`}</span>
                </p>
              </header>
              {items.length === 0 ? (
                <p className="text-sm text-muted">Nothing yet. Some spells and class features give you one.</p>
              ) : (
                <ul className={`grid gap-1 ${b.key === "action" ? "grid-cols-2" : "grid-cols-1"}`}>
                  {items.map((o) => {
                    const done = s.used.some((u) => u.budget === b.key && u.name.split(": ")[0] === o.name);
                    return (
                      <li key={o.name}>
                        <button
                          type="button"
                          onClick={() => setOpen({ budget: b.key, option: o })}
                          className="flex min-h-11 w-full flex-col items-start justify-center rounded-md px-2 py-1 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent sm:min-h-9"
                          style={done ? { background: b.soft } : undefined}
                        >
                          <span className="text-sm leading-snug font-medium">
                            {o.name}
                            {o.tag && (
                              <span className="ml-1 rounded-full bg-accent-soft px-1.5 py-0.5 text-[11px] font-normal">{o.tag}</span>
                            )}
                          </span>
                          {o.hint && b.key !== "action" && <span className="text-xs leading-snug text-muted">{o.hint}</span>}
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

      <section aria-label="This turn" className={`${card} flex flex-col gap-3`}>
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">This turn</h2>
          <button type="button" className={buttonQuiet} onClick={() => save(NONE)} disabled={s.used.length === 0 && s.moved === 0 && Object.values(s.extra).every((n) => n === 0)}>
            Start a new turn
          </button>
        </header>
        <div className="flex flex-wrap gap-2" aria-label="Left this turn">
          {(["action", "bonus", "reaction"] as const).map((k) => (
            <span key={k} className="inline-flex items-center gap-2 rounded-md border border-border px-2.5 py-1 text-sm" style={{ background: left[k] > 0 ? budgetOf(k).soft : undefined }}>
              <span className="size-2.5 rounded-sm" style={{ background: budgetOf(k).tone }} aria-hidden="true" />
              <span className={left[k] > 0 ? "font-medium" : "text-muted line-through"}>{budgetOf(k).title}</span>
              <span className="tabular-nums text-muted">{left[k]} left</span>
              <button
                type="button"
                aria-label={`Add one ${budgetOf(k).title.toLowerCase()} (a spell or feature gave you another)`}
                title="A spell or feature gave you another"
                onClick={() => save({ ...s, extra: { ...s.extra, [k]: s.extra[k] + 1 } })}
                className="-mr-1 grid size-7 place-items-center rounded text-muted hover:bg-surface-2"
              >
                +
              </button>
            </span>
          ))}
          <span className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-sm">
            <span className="font-medium">Move</span>
            <button type="button" aria-label="Moved 5 feet less" className="grid size-7 place-items-center rounded text-muted hover:bg-surface-2" onClick={() => save({ ...s, moved: Math.max(0, s.moved - 5) })}>
              −
            </button>
            <span className="tabular-nums" aria-live="polite">
              {Math.max(0, moveMax - s.moved)} ft left
            </span>
            <button type="button" aria-label="Moved 5 feet" className="grid size-7 place-items-center rounded text-muted hover:bg-surface-2" onClick={() => save({ ...s, moved: Math.min(moveMax, s.moved + 5) })}>
              +
            </button>
          </span>
        </div>
        {s.used.length === 0 ? (
          <p className="text-sm text-muted">Tap an option above, then Use it. What you use shows here.</p>
        ) : (
          <ol className="flex flex-col gap-1" aria-label="Used this turn">
            {s.used.map((u, i) => (
              <li key={`${u.name}-${i}`} className="flex items-center gap-2 text-sm">
                <span className="size-2.5 shrink-0 rounded-sm" style={{ background: budgetOf(u.budget).tone }} aria-hidden="true" />
                <span className="text-muted">{budgetOf(u.budget).title}:</span>
                <span className="font-medium">{u.name}</span>
                <button type="button" onClick={() => undo(i)} className="ml-auto rounded px-2 py-1 text-xs text-muted hover:bg-surface-2" aria-label={`Undo ${u.name}`}>
                  Undo
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      {(slots || spells.length > 0) && (
        <section aria-label="Spells" className={`${card} flex flex-col gap-2`}>
          <header className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">Spells</h2>
            {slots && <span className="text-sm text-muted">Slots: {slots}</span>}
          </header>
          <ul className="grid gap-1 sm:grid-cols-2">
            {spells.map((sp) => (
              <li key={sp.name}>
                <button type="button" onClick={() => setSpell(sp)} className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-surface-2 sm:min-h-9">
                  <span className="grid h-5 min-w-5 place-items-center rounded bg-surface-2 px-1 text-[11px] font-bold text-muted" aria-label={sp.level === 0 ? "cantrip" : sp.level === null ? undefined : `level ${sp.level}`}>
                    {sp.level === 0 ? "C" : (sp.level ?? "?")}
                  </span>
                  <span className="text-sm font-medium">{sp.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Dialog
        open={!!open}
        onClose={() => setOpen(null)}
        side="right"
        title={open?.option.name ?? ""}
        footer={
          open && (
            <>
              {/* A choice of moves (a rogue's Cunning Action) gets one button each, so Dash can add movement. */}
              {(CHOICES[open.option.name] ?? [null]).map((pick) => (
                <button
                  key={pick ?? "use"}
                  type="button"
                  className={button}
                  disabled={!canUse(open.budget)}
                  onClick={() => {
                    use(open.budget, pick ? `${open.option.name}: ${pick}` : open.option.name, open.option.grants);
                    setOpen(null);
                  }}
                >
                  {!canUse(open.budget) ? `No ${budgetOf(open.budget).title.toLowerCase()} left` : pick ?? "Use it"}
                </button>
              )).slice(0, canUse(open.budget) ? undefined : 1)}
            </>
          )
        }
      >
        {open && (
          <div className="flex flex-col gap-3">
            <p className="text-xs font-bold tracking-wide uppercase" style={{ color: budgetOf(open.budget).tone }}>
              {budgetOf(open.budget).title}
              {open.option.tag ? ` · ${open.option.tag}` : ""}
            </p>
            <p className="text-base leading-relaxed">{open.option.what}</p>
            {open.option.name === "Magic" && spells.length > 0 && (
              <p className="text-sm text-muted">Your spells are in the Spells box under the tracker.</p>
            )}
          </div>
        )}
      </Dialog>

      <Dialog
        open={!!spell}
        onClose={() => setSpell(null)}
        side="right"
        title={spell?.name ?? ""}
        footer={
          spell && (
            <>
              <span className="mr-auto self-center text-sm text-muted">Cast it as:</span>
              <button type="button" className={buttonQuiet} disabled={!canUse("reaction")} onClick={() => { use("reaction", spell.name); setSpell(null); }}>
                Reaction
              </button>
              <button type="button" className={buttonQuiet} disabled={!canUse("bonus")} onClick={() => { use("bonus", spell.name); setSpell(null); }}>
                Bonus action
              </button>
              <button type="button" className={button} disabled={!canUse("action")} onClick={() => { use("action", spell.name); setSpell(null); }}>
                Action
              </button>
            </>
          )
        }
      >
        {spell && (
          <div className="flex flex-col gap-3">
            <p className="text-xs font-bold tracking-wide text-muted uppercase">
              {spell.level === 0 ? "Cantrip" : spell.level === null ? "Spell" : `Level ${spell.level} spell`}
            </p>
            <p className="text-base leading-relaxed">{spell.line || "Check the spell's casting time in your book."}</p>
            <p className="text-sm text-muted">Most spells take an action. A few say “bonus action” or “reaction” in their casting time.</p>
          </div>
        )}
      </Dialog>
    </>
  );
}

/** Rules words, one at a time from a dropdown (replaces the long list, issue #415). */
export function RulesWords({ words }: { words: { term: string; what: string; example: string }[] }) {
  const [pick, setPick] = useState("");
  const w = words.find((x) => x.term === pick);
  return (
    <section aria-label="Rules words" className={`${card} flex flex-col gap-2`}>
      <h2 className="text-base font-semibold">Rules words</h2>
      <label className="sr-only" htmlFor="rules-word">
        Pick a rules word
      </label>
      <select id="rules-word" className={select} value={pick} onChange={(e) => setPick(e.target.value)}>
        <option value="">Pick a word…</option>
        {words.map((x) => (
          <option key={x.term} value={x.term}>
            {x.term}
          </option>
        ))}
      </select>
      {w && (
        <div className="border-l-[3px] border-[var(--gold)] pl-3 text-sm leading-relaxed" aria-live="polite">
          <p>
            <b>{w.term}</b> · {w.what}
          </p>
          <p className="text-muted">Example: {w.example}</p>
        </div>
      )}
    </section>
  );
}
