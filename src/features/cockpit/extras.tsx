"use client";

import { useMemo, useState } from "react";
import { button } from "@/components/ui/styles";
import { SoundBoard } from "@/features/audio/sound-board";
import { TreasureRoller } from "@/features/worldbuilding/economy-tools";
import { MOODS } from "@/features/worldbuilding/types";
import { BUILT_IN_TABLES } from "@/features/tables/builtins";
import { NO_PICKS, plainResult, rollOn, tablesFor, type RandomTable, type RollOutcome } from "@/features/tables/random";
import { DEFAULT_TREASURE, drawTreasure, treasureLabel, type TreasureLine, type TreasureOptions } from "@/features/tables/treasure";
import { TreasureBox, TreasureResultView } from "@/features/tables/treasure-box";
import { readTreasureOptions, treasureTrinket, writeTreasureOptions } from "@/features/tables/treasure-store";
import { readPicks, writePicks } from "@/features/tables/session-picks";
import { HouseRulesQuickRef } from "@/features/worldbuilding/views/rules";
import type { WbRow } from "@/features/worldbuilding/ui";

/** World content the cockpit shows beside play: house rules, random tables, mood music (M6 hookups). */
export type CockpitExtras = {
  houseRules: WbRow[];
  tables: { id: string; name: string; fields: Record<string, string> }[];
  sounds: { id: string; name: string; fields: Record<string, string> }[];
  /** The world's own random tables (F-12.05). Built-ins are always added. */
  randomTables?: RandomTable[];
  /** Roleplay cards for NPCs, by id (F-05.08). DM-only fields included: the cockpit is DM-only. */
  roleplay?: Record<string, import("./roleplay").Roleplay>;
};

const paneTitle = "eyebrow";

/** House rules beside the combat tracker (T-05.04.05). Renders nothing with no quick rules. */
export function CombatHouseRules({ worldId, extras }: { worldId: string; extras?: CockpitExtras }) {
  if (!extras?.houseRules.length) return null;
  return <HouseRulesQuickRef worldId={worldId} rows={extras.houseRules} />;
}

/** Roll on any random or treasure table without leaving the cockpit; loot can be logged. */
export function TablesPanel({
  worldId,
  campaignId,
  sessionNumber,
  pcs,
  extras,
  preview = false,
}: {
  worldId: string;
  campaignId: string;
  sessionNumber: number;
  pcs: { id: string; name: string }[];
  extras?: CockpitExtras;
  preview?: boolean;
}) {
  const tables = extras?.tables ?? [];
  const [pick, setPick] = useState(tables[0]?.id ?? "");
  if (!tables.length) return null;
  const table = tables.find((t) => t.id === pick) ?? tables[0];
  return (
    <section aria-label="Treasure tables" className="flex flex-col gap-2">
      <h2 className={paneTitle}>Treasure tables</h2>
      <label className="sr-only" htmlFor="cockpit-table">Treasure table</label>
      <select id="cockpit-table" value={table.id} onChange={(e) => setPick(e.target.value)} className="min-h-11 sm:min-h-9 rounded-md border border-border bg-surface px-2 text-sm">
        {tables.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <TreasureRoller key={table.id} worldId={worldId} table={table} campaignId={campaignId} pcs={pcs} sessionNumber={sessionNumber} preview={preview} />
    </section>
  );
}

/** Roll on any random table from the cockpit (F-12.05 hookup). Results can go to the session log. */
export function CockpitTableRoll({ worldId, extras, onLog }: { worldId?: string; extras?: CockpitExtras; onLog: (text: string) => Promise<void> }) {
  const all = useMemo(() => [...(extras?.randomTables ?? []), ...BUILT_IN_TABLES], [extras?.randomTables]);
  const visible = tablesFor(all);
  const yours = visible.filter((t) => !t.builtIn);
  const builtIn = visible.filter((t) => t.builtIn);
  const [pick, setPick] = useState(visible[0]?.id ?? "");
  const [last, setLast] = useState<{ table: string; out: RollOutcome; logged: boolean; lines?: TreasureLine[]; valueGp?: number } | null>(null);
  const [treasureOpts, setTreasureOpts] = useState<TreasureOptions | null>(null);
  const options = treasureOpts ?? (worldId ? readTreasureOptions(worldId) : DEFAULT_TREASURE);
  const changeOptions = (o: TreasureOptions) => {
    setTreasureOpts(o);
    if (worldId) writeTreasureOptions(worldId, o);
  };
  const table = visible.find((t) => t.id === pick) ?? visible[0];
  if (!table) return null;
  const treasure = !!table.builtIn && table.name === "Treasure";
  const roll = (o = options) => {
    // Review #548: treasure follows the options (where, how much, how tough, what kinds).
    if (treasure) {
      changeOptions(o);
      const res = drawTreasure(o, Math.random, worldId ? readPicks(worldId) : NO_PICKS, treasureTrinket(o, all));
      if (worldId) writePicks(worldId, res.picks);
      setLast({ table: treasureLabel(o), out: { table: table.name, text: res.text, steps: [] }, logged: false, lines: res.lines, valueGp: res.valueGp });
      return;
    }
    // Same session memory as the Random tables page: nothing repeats tonight (review #511).
    const out = rollOn(table, all, Math.random, undefined, worldId ? readPicks(worldId) : undefined);
    if (worldId) writePicks(worldId, out.picks);
    setLast({ table: table.name, out, logged: false });
  };
  const log = async () => {
    if (!last) return;
    await onLog(`${last.table}: ${plainResult(last.out.text).replace(/\n/g, "; ")}`);
    setLast({ ...last, logged: true });
  };
  return (
    <section aria-label="Roll a table" className="flex flex-col gap-2">
      <h2 className={paneTitle}>Roll a table</h2>
      <div className="flex gap-2">
        <label className="sr-only" htmlFor="cockpit-random-table">Random table</label>
        <select id="cockpit-random-table" value={table.id} onChange={(e) => setPick(e.target.value)} className="min-h-11 sm:min-h-9 min-w-0 flex-1 rounded-md border border-border bg-surface px-2 text-sm">
          {yours.length > 0 && <optgroup label="Your tables">{yours.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>}
          <optgroup label="Built in">{builtIn.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>
        </select>
        <button type="button" onClick={() => roll()} aria-label="Roll on table" className={button}>Roll</button>
      </div>
      {treasure && <TreasureBox compact options={options} onChange={changeOptions} onDraw={(o) => roll(o)} />}
      {last && (
        <div aria-live="polite" className="flex flex-col gap-1 rounded-md border border-accent bg-accent-soft p-3 text-sm">
          <span className="text-xs text-muted">{last.table}</span>
          {last.lines ? (
            <div data-testid="cockpit-roll-result">
              <TreasureResultView compact label={last.table} lines={last.lines} valueGp={last.valueGp ?? 0} />
            </div>
          ) : (
            <p className="font-medium" data-testid="cockpit-roll-result">{plainResult(last.out.text)}</p>
          )}
          <button type="button" disabled={last.logged} onClick={log} className="self-start text-accent underline disabled:text-muted disabled:no-underline">
            {last.logged ? "In the log" : "Add to log"}
          </button>
        </div>
      )}
    </section>
  );
}

/** Mood music in the cockpit; switches to "combat" when initiative starts (T-09.04.04). */
export function CockpitSound({ extras }: { extras?: CockpitExtras }) {
  if (!extras?.sounds.length) return null;
  return (
    <section aria-label="Music" className="flex flex-col gap-2">
      <h2 className={paneTitle}>Music</h2>
      <SoundBoard sounds={extras.sounds} moods={MOODS} compact />
    </section>
  );
}
