"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { EncounterAi } from "./encounter-ai";
import { button, buttonQuiet, card, input, label, select } from "@/components/ui/styles";
import { formatCr } from "@/features/compendium/monster";
import { getPack } from "@/features/systems";
import type { MonsterHit } from "./actions";
import { difficulty, groupXp, parseCr, waves, type FoeGroup, type MonsterInfo } from "./encounter";

type Actions = {
  saveFoes: (p: { worldId: string; campaignId: string; id: string; groups: FoeGroup[] }) => Promise<unknown>;
  findMonsters: (p: { q: string; crMin?: number | null; crMax?: number | null; type?: string }) => Promise<MonsterHit[]>;
  monsterById: (id: string) => Promise<MonsterInfo | null>;
};

const CRS = ["0", "1/8", "1/4", "1/2", ...Array.from({ length: 30 }, (_, i) => String(i + 1))];
const TYPES = ["aberration", "beast", "celestial", "construct", "dragon", "elemental", "fey", "fiend", "giant", "humanoid", "monstrosity", "ooze", "plant", "undead"];
const TONE: Record<string, string> = { Low: "text-good", Moderate: "text-accent", High: "text-warn", "Beyond High": "text-bad", Easy: "text-good", Hard: "text-warn", Deadly: "text-bad" };
const n = (v: number) => v.toLocaleString("en-US");
const small = "min-h-9 rounded-md border border-border bg-surface px-2 text-base sm:text-sm";
const errorText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't save");

/** Encounter builder (F-04.05): monster groups, a live difficulty meter, tactics and waves. */
export function EncounterBuilder({
  worldId,
  campaignId,
  encounter,
  monsters: initialMonsters,
  party,
  system,
  actions,
  runHref,
  preview = false,
}: {
  worldId: string;
  campaignId: string;
  encounter: { id: string; name: string; groups: FoeGroup[] };
  monsters: Record<string, MonsterInfo>;
  party: { levels: number[]; absent: string[] };
  system?: string;
  actions: Actions;
  /** The next session's cockpit, where "Add encounter" puts it into initiative. */
  runHref?: string;
  preview?: boolean;
}) {
  const pack = getPack(system);
  const [groups, setGroups] = useState(encounter.groups);
  const [monsters, setMonsters] = useState(initialMonsters);
  const [saved, setSaved] = useState(true);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  // "What if" party: starts from the PC list, never saved.
  const partyLevel = party.levels.length ? Math.round(party.levels.reduce((a, b) => a + b, 0) / party.levels.length) : 3;
  const [whatIf, setWhatIf] = useState<{ size: number; level: number } | null>(null);
  const levels = whatIf ? Array.from({ length: whatIf.size }, () => whatIf.level) : party.levels;
  const math = useMemo(() => difficulty(pack, levels, groups, monsters), [pack, levels, groups, monsters]);
  const top = math.budgets[math.budgets.length - 1]?.[1] ?? 0;

  const change = (next: FoeGroup[]) => {
    setGroups(next);
    setSaved(false);
    setMsg("");
  };
  const patch = (i: number, p: Partial<FoeGroup>) => change(groups.map((g, j) => (j === i ? { ...g, ...p } : g)));

  const add = (g: FoeGroup, info?: MonsterInfo) => {
    if (info) setMonsters((all) => ({ ...all, [info.id]: info }));
    const same = groups.findIndex((x) => x.round === g.round && (g.libId ? x.libId === g.libId : !x.libId && x.name.toLowerCase() === g.name.toLowerCase()));
    if (same >= 0) patch(same, { count: Math.min(20, groups[same].count + g.count) });
    else change([...groups, g]);
  };

  const save = () =>
    start(async () => {
      try {
        if (!preview) await actions.saveFoes({ worldId, campaignId, id: encounter.id, groups });
        setSaved(true);
        setMsg("Saved.");
      } catch (e) {
        setMsg(errorText(e));
      }
    });

  const wave = waves(groups);
  const roundOptions = [1, 2, 3, 4, 5, 6, ...wave.filter((r) => r > 6)];

  return (
    <div className="flex flex-col gap-5">
      <section className={`${card} flex flex-col gap-3`} aria-labelledby="diff-h">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="diff-h" className="eyebrow">
            Difficulty
          </h2>
          <p className={`text-2xl font-semibold ${TONE[math.difficulty] ?? ""}`} data-testid="difficulty">
            {groups.length ? math.difficulty : "No monsters yet"}
          </p>
        </div>
        <div className="relative h-3 overflow-hidden rounded-full bg-surface-2" role="meter" aria-label="Encounter XP against the party's budget" aria-valuemin={0} aria-valuemax={Math.max(1, top)} aria-valuenow={Math.min(math.spent, top)}>
          <div className={`h-full rounded-full ${math.difficulty === "Beyond High" ? "bg-bad" : math.difficulty === "High" ? "bg-warn" : "bg-accent"}`} style={{ width: `${Math.round(math.scale * 100)}%` }} />
          {top > 0 &&
            math.budgets.map(([name, v]) => (
              <span key={name} aria-hidden className="absolute top-0 h-full w-px bg-text/40" style={{ left: `${Math.min(100, (v / (top * 1.25)) * 100)}%` }} />
            ))}
        </div>
        <p className="text-sm">
          <span className="font-medium">{n(math.spent)} XP</span>
          <span className="text-muted"> · {math.budgets.map(([name, v]) => `${name} ${n(v)}`).join(" · ")}</span>
        </p>
        {math.unrated.length > 0 && <p className="text-sm text-warn">No CR for {math.unrated.join(", ")}, so they add nothing. Give custom monsters a CR to count them.</p>}
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-sm">
          {whatIf ? (
            <>
              <span className="text-muted">What if:</span>
              <label className="flex items-center gap-1">
                <input aria-label="Party size" type="number" min={1} max={10} value={whatIf.size} onChange={(e) => setWhatIf({ ...whatIf, size: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })} className={`${small} w-14`} />
                characters at level
              </label>
              <input aria-label="Party level" type="number" min={1} max={20} value={whatIf.level} onChange={(e) => setWhatIf({ ...whatIf, level: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })} className={`${small} w-14`} />
              <button type="button" className="text-muted underline" onClick={() => setWhatIf(null)}>
                Back to the real party
              </button>
            </>
          ) : (
            <>
              <span data-testid="party">
                {party.levels.length ? `Party: ${party.levels.length} ${party.levels.length === 1 ? "character" : "characters"}, level ${[...new Set(party.levels)].join("/")}` : "No characters yet: add PCs to the campaign"}
                {party.absent.length > 0 && <span className="text-muted"> · {party.absent.join(", ")} absent, not counted</span>}
              </span>
              <button type="button" className="text-muted underline" onClick={() => setWhatIf({ size: party.levels.length || 4, level: partyLevel })}>
                What if…
              </button>
            </>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="groups-h">
        <h2 id="groups-h" className="text-lg font-semibold">
          Monsters
        </h2>
        {groups.length === 0 && <p className="text-sm text-muted">Search below to add monsters. The meter updates as you go.</p>}
        <ul className="flex flex-col gap-2">
          {groups.map((g, i) => {
            const info = g.libId ? monsters[g.libId] : undefined;
            const cr = info?.cr ?? g.cr;
            const hp = info?.hp ?? g.hp;
            const ac = info?.ac ?? g.ac;
            return (
              <li key={`${g.libId ?? g.name}-${g.round}-${i}`} className={`${card} flex flex-col gap-2 p-3`} data-testid="foe-group">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center rounded-md border border-border" role="group" aria-label={`How many ${g.name}`}>
                    <button type="button" className="min-h-9 min-w-9 text-lg" aria-label={`One fewer ${g.name}`} onClick={() => (g.count > 1 ? patch(i, { count: g.count - 1 }) : change(groups.filter((_, j) => j !== i)))}>
                      −
                    </button>
                    <span className="min-w-7 text-center font-semibold tabular-nums">{g.count}</span>
                    <button type="button" className="min-h-9 min-w-9 text-lg" aria-label={`One more ${g.name}`} onClick={() => patch(i, { count: Math.min(20, g.count + 1) })}>
                      +
                    </button>
                  </div>
                  <span className="min-w-0 flex-1 font-medium">
                    {g.libId && !preview ? (
                      <Link href={`/library/e/${g.libId}`} className="hover:underline">
                        {g.name}
                      </Link>
                    ) : (
                      g.name
                    )}
                  </span>
                  <label className="flex items-center gap-1 text-sm text-muted">
                    Arrives
                    <select className={small} value={g.round} onChange={(e) => patch(i, { round: Number(e.target.value) })}>
                      {roundOptions.map((r) => (
                        <option key={r} value={r}>
                          {r === 1 ? "at the start" : `round ${r}`}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="button" className="text-sm text-muted underline" onClick={() => change(groups.filter((_, j) => j !== i))}>
                    Remove
                  </button>
                </div>
                <p className="text-xs text-muted">
                  CR {formatCr(cr)} · {n(groupXp(pack, g, info))} XP each{hp ? ` · HP ${hp}` : ""}
                  {ac ? ` · AC ${ac}` : ""}
                  {info?.type ? ` · ${info.type}` : ""}
                  {g.libId && !info ? " · not in Books and rules" : ""}
                </p>
                <input aria-label={`Tactics for ${g.name}`} className={`${small} w-full`} value={g.tactics} maxLength={300} placeholder="Tactics: stay at range, flee at half HP…" onChange={(e) => patch(i, { tactics: e.target.value })} />
              </li>
            );
          })}
        </ul>
        {wave.length > 0 && <p className="text-sm text-muted">Waves arrive on round {wave.join(", ")}. The cockpit adds each wave when you say so.</p>}
      </section>

      <EncounterAi
        worldId={worldId}
        campaignId={campaignId}
        encounter={encounter}
        groups={groups}
        partyText={party.levels.length ? `${party.levels.length} characters, level ${[...new Set(party.levels)].join("/")}` : "unknown"}
        onTactics={(t) => change(groups.map((g, j) => (t[j] ? { ...g, tactics: t[j] } : g)))}
        preview={preview}
      />

      <MonsterSearch
        actions={actions}
        onAdd={(info) => add({ count: 1, name: info.name, libId: info.id, cr: info.cr, hp: null, ac: null, round: 1, tactics: "" }, info)}
        onLoaded={(info) => setMonsters((all) => ({ ...all, [info.id]: info }))}
      />
      <CustomMonster onAdd={(g) => add(g)} />

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-border bg-bg/95 px-4 py-3 backdrop-blur">
        <button type="button" className={button} disabled={pending || saved} onClick={save}>
          {saved ? "Saved" : "Save encounter"}
        </button>
        {msg && (
          <p role="status" className="text-sm text-muted">
            {msg}
          </p>
        )}
        {!saved && !msg && <p className="text-sm text-muted">Unsaved changes</p>}
        {runHref && (
          <Link href={runHref} className="ml-auto text-sm text-muted underline">
            Run it: Run › Combat › Add encounter
          </Link>
        )}
      </div>
    </div>
  );
}

function MonsterSearch({ actions, onAdd, onLoaded }: { actions: Actions; onAdd: (m: MonsterInfo) => void; onLoaded: (m: MonsterInfo) => void }) {
  const [q, setQ] = useState("");
  const [crMin, setCrMin] = useState("");
  const [crMax, setCrMax] = useState("");
  const [type, setType] = useState("");
  const [hits, setHits] = useState<MonsterHit[]>([]);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const active = q.trim().length >= 2 || crMin || crMax || type;

  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => {
      actions
        .findMonsters({ q: q.trim(), crMin: crMin ? parseCr(crMin) : null, crMax: crMax ? parseCr(crMax) : null, type })
        .then(setHits)
        .catch(() => setHits([]));
    }, 200);
    return () => clearTimeout(t);
  }, [q, crMin, crMax, type, active, actions]);

  // Adds at once from the search row (name, CR, type), then fills in HP, AC and XP when the
  // stat block arrives (#126: Add used to wait on the server).
  const pick = (h: MonsterHit) => {
    setErr("");
    const quick: MonsterInfo = { id: h.id, name: h.name, cr: h.cr, xp: null, hp: null, ac: null, type: h.type, data: null };
    onAdd(quick);
    setBusy(h.id);
    actions
      .monsterById(h.id)
      .then((info) => info && onLoaded({ ...info, cr: info.cr ?? h.cr, type: info.type || h.type }))
      .catch(() => setErr(`Added ${h.name}, but couldn't load its stat block.`))
      .finally(() => setBusy((b) => (b === h.id ? "" : b)));
  };

  return (
    <section className={`${card} flex flex-col gap-3`} aria-labelledby="search-h">
      <h2 id="search-h" className="text-sm font-semibold">
        Add from the library
      </h2>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
        <input aria-label="Search monsters" className={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Goblin, owlbear, bandit…" />
        <div className="flex items-center gap-1">
          <select aria-label="Lowest CR" className={`${select} w-20`} value={crMin} onChange={(e) => setCrMin(e.target.value)}>
            <option value="">CR</option>
            {CRS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <span className="text-muted">to</span>
          <select aria-label="Highest CR" className={`${select} w-20`} value={crMax} onChange={(e) => setCrMax(e.target.value)}>
            <option value="">CR</option>
            {CRS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <select aria-label="Creature type" className={`${select} sm:w-36`} value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Any type</option>
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {t[0].toUpperCase() + t.slice(1)}
            </option>
          ))}
        </select>
      </div>
      {active && hits.length === 0 && <p className="text-sm text-muted">No monsters match. Your imported books show up here too.</p>}
      {active && hits.length > 0 && (
        <ul className="flex max-h-80 flex-col divide-y divide-border overflow-auto rounded-md border border-border" aria-label="Monsters found">
          {hits.map((h) => (
            <li key={h.id} className="flex min-h-11 items-center gap-2 px-3 py-1.5 text-sm">
              <span className="min-w-0 flex-1">
                <span className="font-medium">{h.name}</span>
                <span className="block text-xs text-muted">
                  CR {formatCr(h.cr)}
                  {h.type ? ` · ${h.type}` : ""}
                  {h.source ? ` · ${h.source}` : ""}
                </span>
              </span>
              <button type="button" className={`${buttonQuiet} min-h-9 px-3`} onClick={() => pick(h)} aria-label={`Add ${h.name}`}>
                {busy === h.id ? "Added" : "Add"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {err && (
        <p role="alert" className="text-sm text-bad">
          {err}
        </p>
      )}
    </section>
  );
}

function CustomMonster({ onAdd }: { onAdd: (g: FoeGroup) => void }) {
  return (
    <details className={card}>
      <summary className="cursor-pointer text-sm font-semibold">Add a custom monster</summary>
      <form
        className="mt-3 grid gap-2 sm:grid-cols-[1fr_5rem_5rem_5rem_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const name = String(f.get("name") ?? "").trim();
          if (!name) return;
          const num = (k: string) => (Number(f.get(k)) > 0 ? Math.round(Number(f.get(k))) : null);
          onAdd({ count: 1, name, libId: null, cr: parseCr(String(f.get("cr") ?? "")), hp: num("hp"), ac: num("ac"), round: 1, tactics: "" });
          e.currentTarget.reset();
        }}
      >
        <label className={label}>
          Name
          <input name="name" className={input} maxLength={80} placeholder="Mill wraith" />
        </label>
        <label className={label}>
          CR
          <input name="cr" className={input} placeholder="1/2" />
        </label>
        <label className={label}>
          HP
          <input name="hp" className={input} inputMode="numeric" />
        </label>
        <label className={label}>
          AC
          <input name="ac" className={input} inputMode="numeric" />
        </label>
        <button className={`${buttonQuiet} self-end`}>Add</button>
      </form>
    </details>
  );
}
