"use client";

import { useState } from "react";
import type { Action, CombatState } from "@/features/combat/combat";
import { roundCombatants, waves } from "@/features/encounters/encounter";
import type { CockpitEncounters } from "./api";

const small = "min-h-9 rounded-md border border-border bg-surface px-2 text-base sm:text-sm";

/** "Add encounter" (T-04.05.06): a prepared fight, or one of its waves, straight into initiative. */
export function EncounterAdd({ encounters, state, dispatch }: { encounters: CockpitEncounters; state: CombatState; dispatch: (a: Action) => void }) {
  const options = encounters.list.flatMap((e) => [
    ...(e.groups.some((g) => g.round === 1) ? [{ key: `${e.id}:1`, id: e.id, round: 1, label: e.name }] : []),
    ...waves(e.groups).map((r) => ({ key: `${e.id}:${r}`, id: e.id, round: r, label: `${e.name} · round ${r} wave` })),
  ]);
  const [pick, setPick] = useState(options[0]?.key ?? "");
  const [rollHp, setRollHp] = useState(false);
  const [added, setAdded] = useState<string[]>([]);
  const chosen = options.find((o) => o.key === pick);
  if (!options.length) return null;

  const add = () => {
    const e = chosen && encounters.list.find((x) => x.id === chosen.id);
    if (!chosen || !e) return;
    const list = roundCombatants(e.groups, chosen.round, encounters.monsters, state.combatants, { rollHp });
    dispatch({ type: "add", combatants: list });
    // A wave joining a running fight rolls its own initiative.
    if (state.turn >= 0) dispatch({ type: "rollInit", onlyMissing: true });
    dispatch({ type: "log", text: `${chosen.label}: ${list.length} ${list.length === 1 ? "creature joins" : "creatures join"}`, kind: "info" });
    setAdded((all) => [...all, chosen.key]);
    const next = options.find((o) => o.key !== chosen.key && !added.includes(o.key) && o.id === chosen.id);
    if (next) setPick(next.key);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-surface-2 p-2">
      <label className="flex min-w-48 flex-1 items-center gap-2 text-sm">
        <span className="shrink-0 font-medium">Encounter</span>
        <select className={`${small} min-w-0 flex-1`} value={pick} onChange={(e) => setPick(e.target.value)}>
          {options.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
              {added.includes(o.key) ? " (added)" : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-1 text-sm">
        <input type="checkbox" checked={rollHp} onChange={(e) => setRollHp(e.target.checked)} />
        Roll HP
      </label>
      <button type="button" className={small} onClick={add}>
        Add encounter
      </button>
    </div>
  );
}
