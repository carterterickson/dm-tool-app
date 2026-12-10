"use client";

// Turn order on the map page (combat-on-the-map pick A, Dec 10 2026): initiative, HP with a
// Damage / Heal / Temp / Max flyout, conditions, Next and Undo, and new arrivals waiting to roll in.

import { useEffect, useRef, useState } from "react";
import { CONDITIONS, current, order, type Action, type Combatant, type CombatState } from "@/features/combat/combat";
import { button, buttonQuiet } from "@/components/ui/styles";
import { fightDifficulty } from "./fight";

const small = buttonQuiet.replace("px-4", "px-2.5");
// Solid buttons are built whole: adding colours on top of the quiet button lost to its own (#545).
const primary = button.replace("px-4", "px-2.5");
const danger = button.replace("px-4", "px-2.5").replace("border-accent bg-accent", "border-bad bg-bad").replace("text-accent-text", "text-white");

/** Game time for a round count: a round is 6 seconds. */
export function roundTime(rounds: number) {
  const s = Math.max(0, rounds) * 6;
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`;
}
const SIDE_DOT: Record<Combatant["side"], string> = { pc: "#3b6fd1", ally: "#2f8f6a", foe: "#b23a3a" };

export function FightPanel({
  combat,
  dispatch,
  selected,
  onSelect,
  onAddAllTokens,
  untracked,
  onEnd,
  party,
  onAddParty,
}: {
  /** Adds the campaign's PCs who aren't in the fight yet; absent when all are in. */
  onAddParty?: () => void;
  combat: CombatState;
  /** The campaign's party, for the difficulty line. */
  party?: { levels: number[]; system?: string | null };
  dispatch: (a: Action) => void;
  /** Combatant whose token is selected on the map. */
  selected?: string | null;
  onSelect: (combatantId: string) => void;
  /** Tokens on the map that aren't in the fight yet. */
  untracked: number;
  onAddAllTokens: () => void;
  onEnd: () => void;
}) {
  const list = order(combat);
  const active = current(combat);
  const started = combat.turn >= 0;
  const waiting = started ? list.filter((c) => c.init === null) : [];
  const inOrder = started ? list.filter((c) => c.init !== null) : list;
  const [hpFor, setHpFor] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);

  return (
    <section aria-label="Fight" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">{started ? "Turn order" : "Fight"}</h2>
        {started && (
          <span className="text-xs text-muted tabular-nums" aria-label="Round" title="A round is 6 seconds of game time">
            Round {combat.round} · {roundTime(combat.round)}
          </span>
        )}
      </div>
      {party && <Difficulty combat={combat} party={party} />}
      {list.length === 0 ? (
        <p className="text-sm text-muted">Add creatures from the left, the party, or the tokens already on the map.</p>
      ) : (
        <ol className="flex flex-col gap-0.5" aria-label="Turn order">
          {inOrder.map((c) => (
            <Row key={c.id} c={c} active={c.id === active?.id} selected={c.id === selected} dispatch={dispatch} onSelect={onSelect} hpOpen={hpFor === c.id} setHpFor={setHpFor} />
          ))}
        </ol>
      )}
      {(untracked > 0 || onAddParty) && (
        <div className="flex flex-wrap gap-1.5">
          {onAddParty && (
            <button type="button" className={small} onClick={onAddParty}>
              + The party
            </button>
          )}
          {untracked > 0 && (
            <button type="button" className={small} onClick={onAddAllTokens}>
              + Tokens on the map ({untracked})
            </button>
          )}
        </div>
      )}
      {waiting.length > 0 && (
        <div className="flex flex-col gap-1 rounded-md border border-dashed border-border p-2" aria-label="Waiting to join">
          <div className="flex items-center gap-2">
            <span className="mr-auto text-xs font-semibold text-muted">Waiting to join</span>
            <button type="button" className={small} onClick={() => dispatch({ type: "rollInit", onlyMissing: true })}>
              Roll them in
            </button>
          </div>
          {waiting.map((c) => (
            <Row key={c.id} c={c} active={false} selected={c.id === selected} dispatch={dispatch} onSelect={onSelect} hpOpen={hpFor === c.id} setHpFor={setHpFor} />
          ))}
        </div>
      )}
      {list.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
          {started ? (
            <>
              <button type="button" className={small} aria-label="Undo turn" title="Back one turn (P)" onClick={() => dispatch({ type: "prev" })}>
                ↶
              </button>
              <button type="button" className={primary} title="Next turn (N)" onClick={() => dispatch({ type: "next" })}>
                Next ▸
              </button>
            </>
          ) : (
            <>
              {list.some((c) => c.init === null) && (
                <button type="button" className={small} onClick={() => dispatch({ type: "rollInit", onlyMissing: true })}>
                  Roll initiative
                </button>
              )}
              <button
                type="button"
                className={primary}
                onClick={() => {
                  dispatch({ type: "rollInit", onlyMissing: true });
                  dispatch({ type: "start" });
                }}
              >
                Start fight
              </button>
            </>
          )}
          {confirmEnd ? (
            <span className="ml-auto flex items-center gap-1 text-xs">
              End?
              <button
                type="button"
                className={small}
                onClick={() => {
                  setConfirmEnd(false);
                  onEnd();
                }}
              >
                Yes, end fight
              </button>
              <button type="button" className={small} onClick={() => setConfirmEnd(false)}>
                No
              </button>
            </span>
          ) : (
            <button type="button" className={`${small} ml-auto`} onClick={() => setConfirmEnd(true)}>
              End fight
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function Row({
  c,
  active,
  selected,
  dispatch,
  onSelect,
  hpOpen,
  setHpFor,
}: {
  c: Combatant;
  active: boolean;
  selected: boolean;
  dispatch: (a: Action) => void;
  onSelect: (id: string) => void;
  hpOpen: boolean;
  setHpFor: (id: string | null) => void;
}) {
  const low = c.hp <= c.hpMax / 2;
  const down = c.hp <= 0 || c.dead;
  return (
    <li
      className={`relative flex flex-wrap items-center gap-1.5 rounded-md px-1.5 py-1 text-sm ${active ? "bg-accent-soft" : selected ? "bg-surface-2" : ""} ${down ? "opacity-60" : ""}`}
      aria-current={active ? "true" : undefined}
      data-combatant={c.name}
    >
      <input
        aria-label={`${c.name} initiative`}
        inputMode="numeric"
        className="h-7 w-9 rounded border border-border bg-surface px-1 text-center text-xs"
        value={c.init ?? ""}
        placeholder="–"
        onChange={(e) => dispatch({ type: "setInit", id: c.id, init: e.target.value === "" ? null : Number(e.target.value) || 0 })}
      />
      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: SIDE_DOT[c.side] }} />
      <button type="button" className="min-w-0 flex-1 truncate text-left" onClick={() => onSelect(c.id)}>
        {c.name}
      </button>
      <button
        type="button"
        aria-label={`${c.name} HP ${c.hp} of ${c.hpMax}`}
        aria-expanded={hpOpen}
        onClick={() => setHpFor(hpOpen ? null : c.id)}
        className={`h-7 shrink-0 rounded border px-1.5 text-xs font-semibold tabular-nums ${down ? "border-border text-muted" : low ? "border-bad/40 text-bad" : "border-border"} bg-surface`}
      >
        {c.hp}
        <span className="font-normal text-muted">/{c.hpMax}</span>
        {c.temp > 0 && <span className="text-accent"> +{c.temp}</span>}
      </button>
      <button type="button" aria-label={`Take ${c.name} out of the fight`} title="Out of the fight (the token stays)" className="h-7 px-1 text-muted hover:text-bad" onClick={() => dispatch({ type: "remove", id: c.id })}>
        ×
      </button>
      {c.conditions.length > 0 && (
        <div className="flex w-full flex-wrap gap-1 pl-11">
          {c.conditions.map((k) => (
            <button key={k.name} type="button" title="Remove" className="rounded bg-surface-2 px-1.5 text-[11px]" onClick={() => dispatch({ type: "removeCondition", id: c.id, name: k.name })}>
              {k.name}
              {k.rounds ? ` ${k.rounds}` : ""} ×
            </button>
          ))}
        </div>
      )}
      {hpOpen && <HpFlyout c={c} dispatch={dispatch} onClose={() => setHpFor(null)} />}
    </li>
  );
}

/** Damage / Heal / Temp HP / Max HP, plus conditions (D&D Beyond's HP flyout). */
function HpFlyout({ c, dispatch, onClose }: { c: Combatant; dispatch: (a: Action) => void; onClose: () => void }) {
  const [n, setN] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
    const off = (e: PointerEvent) => !box.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest?.(`[aria-label^="${CSS.escape(c.name)} HP"]`) && onClose();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("pointerdown", off);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", off);
      window.removeEventListener("keydown", esc);
    };
  }, [c.name, onClose]);
  const amount = Math.max(0, Math.round(Number(n) || 0));
  const act = (a: Action) => {
    if (!amount) return;
    dispatch(a);
    setN("");
    onClose();
  };
  return (
    <div ref={box} role="dialog" aria-label={`${c.name} HP`} className="absolute top-full right-0 z-30 mt-1 flex w-60 flex-col gap-2 rounded-lg border border-border bg-surface p-3 shadow-lg">
      <div className="text-sm font-semibold">
        {c.name} · {c.hp}/{c.hpMax}
        {c.ac != null && <span className="font-normal text-muted"> · AC {c.ac}</span>}
      </div>
      <input
        ref={field}
        aria-label="Amount"
        inputMode="numeric"
        className="h-9 rounded-md border border-border bg-bg px-2 text-base"
        value={n}
        onChange={(e) => setN(e.target.value.replace(/[^\d]/g, ""))}
        onKeyDown={(e) => e.key === "Enter" && act({ type: "damage", id: c.id, amount })}
        placeholder="How much? Enter = damage"
      />
      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" className={danger} onClick={() => act({ type: "damage", id: c.id, amount })}>
          − Damage
        </button>
        <button type="button" className={small} onClick={() => act({ type: "heal", id: c.id, amount })}>
          + Heal
        </button>
        <button type="button" className={small} title="Replaces any temporary HP" onClick={() => act({ type: "temp", id: c.id, amount })}>
          Temp HP
        </button>
        <button type="button" className={small} title="Set a new maximum" onClick={() => act({ type: "update", id: c.id, patch: { hpMax: amount, hp: Math.min(c.hp, amount) } })}>
          Max HP
        </button>
      </div>
      <select
        aria-label="Add a condition"
        className="h-9 rounded-md border border-border bg-surface px-2 text-sm"
        value=""
        onChange={(e) => {
          if (e.target.value) dispatch({ type: "addCondition", id: c.id, condition: { name: e.target.value } });
        }}
      >
        <option value="">Add a condition…</option>
        {CONDITIONS.filter((k) => !c.conditions.some((x) => x.name === k)).map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
    </div>
  );
}

const HEAT: Record<string, string> = { Low: "text-good", Moderate: "text-warn", High: "text-bad", "Beyond High": "text-bad font-semibold" };

/** "High · 1,100 XP" for the foes still standing, against the party's 2024 budget. */
function Difficulty({ combat, party }: { combat: CombatState; party: { levels: number[]; system?: string | null } }) {
  const d = fightDifficulty(combat, party.levels, party.system);
  if (!d.foes) return null;
  const lv = [...new Set(party.levels)].join("/");
  const title = d.budgets.map(([n, v]) => `${n}: ${v.toLocaleString()} XP`).join(" · ");
  return (
    <p aria-label="Difficulty" className="text-xs text-muted" title={title}>
      <span className={HEAT[d.difficulty] ?? ""}>{d.difficulty}</span>
      {" · "}
      {d.spent.toLocaleString()} XP
      {party.levels.length ? ` · ${party.levels.length} PCs, level ${lv}` : ""}
      {d.unrated.length ? ` · ${d.unrated.length} without CR` : ""}
    </p>
  );
}
