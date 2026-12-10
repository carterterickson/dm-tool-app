"use client";

import { useEffect, useRef, useState } from "react";
import { CONDITIONS, current, order, parseHpInput, type Action, type Combatant, type CombatState } from "@/features/combat/combat";
import { monsterCombatants, type MonsterData } from "@/features/compendium/monster";
import type { StoryRow } from "@/features/sessions/prep";
import type { CockpitApi, CockpitEncounters, RuleHit } from "./api";
import { EncounterAdd } from "./encounter-add";
import { EmptyState } from "@/components/ui/empty-state";

const small = "min-h-9 rounded-md border border-border bg-surface px-2 text-base sm:text-sm";

/** Initiative and combat tracker UI (F-05.03). State lives in the parent; this dispatches. */
export function CombatPanel({
  state,
  dispatch,
  pcs,
  api,
  onShowRule,
  onEnd,
  encounters,
}: {
  state: CombatState;
  dispatch: (a: Action) => void;
  pcs: StoryRow[];
  api: CockpitApi;
  onShowRule: (id: string) => void;
  onEnd: () => void;
  /** Prepared encounters (F-04.05) to add in one go. */
  encounters?: CockpitEncounters;
}) {
  const list = order(state);
  const active = current(state);
  const started = state.turn >= 0;
  const missingInit = state.combatants.some((c) => c.init === null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        dispatch({ type: "next" });
      }
      if (e.key === "p" || e.key === "P") dispatch({ type: "prev" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatch]);

  const addParty = () => {
    const present = new Set(state.combatants.map((c) => c.entityId));
    dispatch({
      type: "add",
      combatants: pcs
        .filter((p) => !present.has(p.id) && p.status !== "absent")
        .map((p) => ({
          name: p.name,
          side: "pc" as const,
          entityId: p.id,
          hpMax: Number(p.fields.hp_max) || 10,
          ac: Number(p.fields.ac) || null,
          initBonus: Number(p.fields.init) || 0,
        })),
    });
  };

  return (
    <section aria-label="Combat" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm tabular-nums" aria-live="polite">
          {started ? `Round ${state.round}` : "Not started"}
        </span>
        {active && <span className="text-sm text-muted">· {active.name}&apos;s turn</span>}
        <span className="ml-auto flex flex-wrap gap-2">
          {missingInit && (
            <button type="button" className={small} onClick={() => dispatch({ type: "rollInit", onlyMissing: true })}>
              Roll missing initiative
            </button>
          )}
          {started && (
            <button type="button" className={small} onClick={() => dispatch({ type: "prev" })} aria-keyshortcuts="P">
              ← Prev
            </button>
          )}
          <button
            type="button"
            disabled={state.combatants.length === 0}
            onClick={() => dispatch({ type: started ? "next" : "start" })}
            aria-keyshortcuts="N"
            className="min-h-9 rounded-md bg-accent px-4 text-sm font-medium text-accent-text disabled:opacity-50"
          >
            {started ? "Next turn (N)" : "Start combat"}
          </button>
        </span>
      </div>

      {state.prompt && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-md border border-warn bg-warn/10 p-2 text-sm">
          <span className="flex-1">{state.prompt.text}</span>
          <button type="button" className={small} onClick={() => dispatch({ type: "concentrationResult", id: state.prompt!.id, kept: true })}>
            Kept it
          </button>
          <button type="button" className={small} onClick={() => dispatch({ type: "concentrationResult", id: state.prompt!.id, kept: false })}>
            Lost it
          </button>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState compact icon="fight" title="No one in the fight yet" hint="Add the party and some monsters below." />
      ) : (
        <ol className="flex flex-col gap-1">
          {list.map((c) => (
            <Row key={c.id} c={c} active={active?.id === c.id} dispatch={dispatch} onShowRule={onShowRule} />
          ))}
        </ol>
      )}

      <AddBar pcsCount={pcs.length} onAddParty={addParty} dispatch={dispatch} api={api} combatants={state.combatants} />
      {encounters && encounters.list.length > 0 && <EncounterAdd encounters={encounters} state={state} dispatch={dispatch} />}

      {started && (
        <button type="button" className={`${small} self-start text-muted`} onClick={onEnd}>
          End combat
        </button>
      )}
    </section>
  );
}

function hpColor(c: Combatant) {
  const r = c.hp / c.hpMax;
  return r > 0.5 ? "bg-good" : r > 0.25 ? "bg-warn" : "bg-bad";
}

function Row({ c, active, dispatch, onShowRule }: { c: Combatant; active: boolean; dispatch: (a: Action) => void; onShowRule: (id: string) => void }) {
  const [hp, setHp] = useState("");
  const [err, setErr] = useState(false);
  const [condOpen, setCondOpen] = useState(false);
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active]);
  const down = c.hp <= 0;
  const apply = () => {
    const r = parseHpInput(hp);
    if (!r) return setErr(true);
    setErr(false);
    dispatch(r.kind === "damage" ? { type: "damage", id: c.id, amount: r.amount } : r.kind === "heal" ? { type: "heal", id: c.id, amount: r.amount } : { type: "temp", id: c.id, amount: r.amount });
    setHp("");
  };
  return (
    <li
      ref={ref}
      aria-current={active ? "true" : undefined}
      className={`flex flex-col gap-1 rounded-md border px-2 py-1.5 ${active ? "border-transparent bg-accent-soft" : "border-transparent hover:bg-surface"}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`init-${c.id}`}>
          Initiative for {c.name}
        </label>
        <input
          id={`init-${c.id}`}
          inputMode="numeric"
          defaultValue={c.init ?? ""}
          key={`i${c.init}`}
          placeholder="–"
          onBlur={(e) => {
            const v = e.target.value.trim();
            const n = v === "" ? null : Number(v);
            if (v === "" || Number.isFinite(n)) dispatch({ type: "setInit", id: c.id, init: n });
          }}
          className={`h-8 w-11 rounded border border-transparent bg-transparent text-center font-mono text-[15px] font-semibold tabular-nums hover:border-border focus:border-accent focus:bg-surface ${active ? "text-accent" : "text-muted"}`}
        />
        <button
          type="button"
          onClick={() => c.compendiumId && onShowRule(c.compendiumId)}
          className={`flex min-w-24 flex-1 items-center gap-2 truncate text-left font-semibold ${c.dead || (down && c.side !== "pc") ? "line-through" : ""} ${c.compendiumId ? "hover:underline" : "cursor-default"}`}
          title={c.note}
        >
          <span aria-hidden="true" className={`token ${c.side === "pc" ? "" : c.side === "ally" ? "token-ally" : "token-foe"}`} />
          {c.name}
          {c.dead && " (dead)"}
          {!c.dead && down && c.side !== "pc" && " (down)"}
        </button>
        {c.ac !== null && <span className="rounded border border-border px-1.5 font-mono text-xs tabular-nums" title="Armor class"><span className="text-muted">AC</span> {c.ac}</span>}
        <button type="button" aria-label={`Remove ${c.name}`} onClick={() => dispatch({ type: "remove", id: c.id })} className="h-8 px-1 text-muted hover:text-bad sm:order-last">
          ✕
        </button>
        <div className="flex w-full items-center gap-2 pl-12 sm:w-auto sm:pl-0">
        <div className="flex flex-1 flex-col gap-0.5 sm:w-32 sm:flex-none" title={`${c.hp}/${c.hpMax}${c.temp ? ` +${c.temp} temp` : ""}`}>
          <span className="text-right font-mono text-xs tabular-nums">
            {c.hp}/{c.hpMax}
            {c.temp > 0 && <span className="text-pc"> +{c.temp}</span>}
          </span>
          <span className="h-[5px] overflow-hidden rounded-full bg-surface-2">
            <span className={`block h-full ${hpColor(c)}`} style={{ width: `${Math.max(0, (c.hp / c.hpMax) * 100)}%` }} />
          </span>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
          className="flex"
        >
          <label className="sr-only" htmlFor={`hp-${c.id}`}>
            Damage or heal {c.name}
          </label>
          <input
            id={`hp-${c.id}`}
            value={hp}
            onChange={(e) => {
              setHp(e.target.value);
              setErr(false);
            }}
            placeholder="-dmg +heal"
            aria-invalid={err}
            className={`h-8 w-24 rounded border bg-surface-2 px-1 font-mono text-sm ${err ? "border-bad" : "border-border"}`}
          />
        </form>
        </div>

      </div>
      <div className="flex flex-wrap items-center gap-1 pl-12 text-xs">
        {c.conditions.map((k) => (
          <button
            key={k.name}
            type="button"
            onClick={() => dispatch({ type: "removeCondition", id: c.id, name: k.name })}
            className="rounded-full border border-border bg-surface px-2 py-0.5 text-warn"
            title="Click to remove"
          >
            {k.name}
            {k.rounds !== undefined && ` ${k.rounds}r`} ✕
          </button>
        ))}
        {c.concentration && (
          <button type="button" onClick={() => dispatch({ type: "concentrate", id: c.id, spell: null })} className="rounded-full bg-accent-soft px-2 py-0.5" title="Click to drop">
            ◎ {c.concentration} ✕
          </button>
        )}
        {c.recharge.map((r) => (
          <button
            key={r.name}
            type="button"
            onClick={() => r.ready && dispatch({ type: "useRecharge", id: c.id, name: r.name })}
            className={`rounded-full px-2 py-0.5 ${r.ready ? "bg-good/15 text-good" : "bg-surface-2 text-muted line-through"}`}
            title={r.ready ? "Ready. Click when used." : `Recharges on ${r.min}+ at start of turn`}
          >
            {r.name} {r.min}–6
          </button>
        ))}
        {c.legendary && (
          <span className="flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5">
            Legendary {c.legendary.max - c.legendary.used}/{c.legendary.max}
            <button type="button" aria-label="Use a legendary action" onClick={() => dispatch({ type: "legendary", id: c.id, delta: 1 })}>
              −
            </button>
          </span>
        )}
        {c.side === "pc" && down && !c.dead && (
          <span className="flex items-center gap-1 rounded-full bg-bad/10 px-2 py-0.5">
            Death saves ✓{c.deathSaves.success} ✕{c.deathSaves.fail}
            {(["success", "fail", "crit", "critfail"] as const).map((r) => (
              <button key={r} type="button" onClick={() => dispatch({ type: "deathSave", id: c.id, result: r })} className="rounded border border-border px-1">
                {{ success: "✓", fail: "✕", crit: "20", critfail: "1" }[r]}
              </button>
            ))}
          </span>
        )}
        {c.stable && <span className="text-good">stable</span>}
        <button type="button" onClick={() => setCondOpen((o) => !o)} className="rounded-full border border-dashed border-border px-2 py-0.5 text-muted">
          + condition
        </button>
        {condOpen && (
          <ConditionPicker
            onPick={(name, rounds, spell) => {
              if (name === "Concentration") dispatch({ type: "concentrate", id: c.id, spell: spell || "a spell" });
              else dispatch({ type: "addCondition", id: c.id, condition: { name, rounds: rounds || undefined, ends: "end" } });
              setCondOpen(false);
            }}
          />
        )}
      </div>
    </li>
  );
}

function ConditionPicker({ onPick }: { onPick: (name: string, rounds: number, spell: string) => void }) {
  const [rounds, setRounds] = useState("");
  const [spell, setSpell] = useState("");
  return (
    <span className="flex flex-wrap items-center gap-1">
      <input value={rounds} onChange={(e) => setRounds(e.target.value)} inputMode="numeric" placeholder="rounds" aria-label="Rounds (optional)" className="h-7 w-16 rounded border border-border bg-surface px-1" />
      <input value={spell} onChange={(e) => setSpell(e.target.value)} placeholder="spell" aria-label="Concentration spell" className="h-7 w-24 rounded border border-border bg-surface px-1" />
      {["Concentration", ...CONDITIONS].map((n) => (
        <button key={n} type="button" onClick={() => onPick(n, Number(rounds) || 0, spell)} className="rounded border border-border px-1.5 py-0.5 hover:bg-surface-2">
          {n}
        </button>
      ))}
    </span>
  );
}

function AddBar({ pcsCount, onAddParty, dispatch, api, combatants }: { pcsCount: number; onAddParty: () => void; dispatch: (a: Action) => void; api: CockpitApi; combatants: Combatant[] }) {
  const [q, setQ] = useState("");
  const [n, setN] = useState("1");
  const [hitState, setHits] = useState<RuleHit[]>([]);
  const hits = q.trim().length >= 2 ? hitState : [];
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => api.searchRules(q, ["creature"]).then(setHits), 200);
    return () => clearTimeout(t);
  }, [q, api]);

  async function addMonster(hit: RuleHit) {
    setBusy(true);
    const rule = await api.getRule(hit.id);
    setBusy(false);
    if (!rule) return;
    const already = combatants.filter((c) => c.compendiumId === rule.id).length;
    dispatch({ type: "add", combatants: monsterCombatants(rule.id, rule.data as unknown as MonsterData, Math.min(20, Math.max(1, Number(n) || 1)), already + 1) });
    setQ("");
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-2">
      <div className="flex flex-wrap gap-2">
        {pcsCount > 0 && (
          <button type="button" onClick={onAddParty} className={small}>
            Add the party
          </button>
        )}
        <div className="relative min-w-48 flex-1">
          <label className="sr-only" htmlFor="add-monster">
            Add a monster
          </label>
          <input id="add-monster" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add monster: goblin, owlbear…" className={`${small} w-full`} />
          {hits.length > 0 && (
            <ul className="absolute right-0 left-0 z-20 mt-1 max-h-64 overflow-auto rounded-md border border-border bg-surface p-1 shadow-lg">
              {hits.map((h) => (
                <li key={h.id}>
                  <button type="button" disabled={busy} onClick={() => addMonster(h)} className="flex w-full flex-col rounded px-2 py-1.5 text-left text-sm hover:bg-accent-soft">
                    <span className="font-medium">{h.name}</span>
                    <span className="text-xs text-muted">
                      {h.summary} · {h.source_key}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <label className="flex items-center gap-1 text-sm">
          ×
          <input value={n} onChange={(e) => setN(e.target.value)} inputMode="numeric" aria-label="How many" className={`${small} w-12`} />
        </label>
      </div>
      <CustomAdd dispatch={dispatch} />
    </div>
  );
}

function CustomAdd({ dispatch }: { dispatch: (a: Action) => void }) {
  return (
    <form
      className="flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const name = String(f.get("name") || "").trim();
        if (!name) return;
        const hp = Number(f.get("hp")) || 1;
        dispatch({
          type: "add",
          combatants: [{ name, side: f.get("side") === "pc" ? "pc" : f.get("side") === "ally" ? "ally" : "foe", hpMax: hp, ac: Number(f.get("ac")) || null, init: f.get("init") ? Number(f.get("init")) : null }],
        });
        e.currentTarget.reset();
      }}
    >
      <input name="name" placeholder="Custom: name" aria-label="Custom name" className={`${small} min-w-32 flex-1`} />
      <input name="hp" placeholder="HP" aria-label="HP" inputMode="numeric" className={`${small} w-16`} />
      <input name="ac" placeholder="AC" aria-label="AC" inputMode="numeric" className={`${small} w-14`} />
      <input name="init" placeholder="Init" aria-label="Initiative" inputMode="numeric" className={`${small} w-14`} />
      <select name="side" aria-label="Side" className={small}>
        <option value="foe">Foe</option>
        <option value="ally">Ally</option>
        <option value="pc">PC</option>
      </select>
      <button className={small}>Add</button>
    </form>
  );
}
