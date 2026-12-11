"use client";

import Link from "next/link";
import { useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { button, buttonQuiet, input, select, textarea } from "@/components/ui/styles";
import { FieldAi } from "@/features/ai/field-ai";
import { createStub } from "@/features/lore/actions";
import { BUILT_IN_TABLES } from "./builtins";
import { tableHint } from "./table-ai";
import { fromPaste, nameFromResult, parseEntries, plainResult, pushHistory, resultCount, rollOn, tablesFor, type HistoryItem, type RandomTable, type RollOutcome } from "./random";
import { EMPTY_PICKS, readPicks, subscribePicks, writePicks } from "./session-picks";
import { drawTreasure, treasureLabel, type TreasureLine, type TreasureOptions } from "./treasure";
import { TreasureBox, TreasureResultView } from "./treasure-box";
import { readTreasureOptions, treasureTrinket, writeTreasureOptions } from "./treasure-store";

type Place = { id: string; name: string; type: string };

const SAVE_AS = [
  { type: "npc", label: "NPC" },
  { type: "location", label: "Place" },
  { type: "item", label: "Item" },
  { type: "inbox", label: "Note" },
] as const;

// Roll history lives on this device. Memory is the source of truth; localStorage is a best-effort copy.
const EMPTY: HistoryItem[] = [];
const memory = new Map<string, HistoryItem[]>();
const listeners = new Set<() => void>();

function readHistory(key: string): HistoryItem[] {
  const hit = memory.get(key);
  if (hit) return hit;
  let list: HistoryItem[] = EMPTY;
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(parsed)) list = parsed.slice(0, 25);
  } catch {
    /* blocked or bad data: start empty */
  }
  memory.set(key, list);
  return list;
}

function writeHistory(key: string, list: HistoryItem[]) {
  memory.set(key, list);
  try {
    if (list.length) localStorage.setItem(key, JSON.stringify(list));
    else localStorage.removeItem(key);
  } catch {
    /* history is a convenience */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Roll on built-in and custom tables, keep a history, save results as entities (F-12.05). */
export function TableRoller({ worldId, tables, places, preview = false }: { worldId: string; tables: RandomTable[]; places: Place[]; preview?: boolean }) {
  const [local, setLocal] = useState<RandomTable[]>([]);
  const all = useMemo(() => [...tables, ...local, ...BUILT_IN_TABLES], [tables, local]);
  const [scope, setScope] = useState("");
  const [last, setLast] = useState<{ table: RandomTable; out: RollOutcome; treasure?: { lines: TreasureLine[]; valueGp: number; options: TreasureOptions } } | null>(null);
  const [showSteps, setShowSteps] = useState(false);
  const historyKey = `dmtool:rolls:${worldId}`;
  const history = useSyncExternalStore(subscribe, () => readHistory(historyKey), () => EMPTY);
  const [saved, setSaved] = useState<Record<string, { id: string; type: string }>>({});
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const visible = tablesFor(all, scope || undefined);
  const yours = visible.filter((t) => !t.builtIn);
  const builtIn = visible.filter((t) => t.builtIn);
  const scopes = places.filter((p) => all.some((t) => t.where === p.id));
  const scopeName = (id?: string) => places.find((p) => p.id === id)?.name;

  const picks = useSyncExternalStore(subscribePicks, () => readPicks(worldId), () => EMPTY_PICKS);
  // Review #548: built-in Treasure opens its options first; the draw follows them.
  const isTreasure = (t: RandomTable) => !!t.builtIn && t.name === "Treasure";
  const [boxOpen, setBoxOpen] = useState(false);
  const [treasureOpts, setTreasureOpts] = useState<TreasureOptions | null>(null);
  const options = treasureOpts ?? readTreasureOptions(worldId);
  const changeOptions = (o: TreasureOptions) => {
    setTreasureOpts(o);
    writeTreasureOptions(worldId, o);
  };
  const remember = (label: string, text: string) => {
    const item: HistoryItem = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, table: label, text, at: Date.now() };
    writeHistory(historyKey, pushHistory(readHistory(historyKey), item));
  };
  const drawT = (table: RandomTable, o: TreasureOptions) => {
    changeOptions(o);
    const res = drawTreasure(o, Math.random, readPicks(worldId), treasureTrinket(o, all));
    writePicks(worldId, res.picks);
    setLast({ table, out: { table: table.name, text: res.text, steps: [] }, treasure: { lines: res.lines, valueGp: res.valueGp, options: o } });
    setBoxOpen(false);
    setShowSteps(false);
    setError("");
    remember(treasureLabel(o), res.text);
  };
  const doRoll = (table: RandomTable) => {
    if (isTreasure(table)) {
      setBoxOpen(true);
      return;
    }
    // No repeats this session (review #511): the draw skips what's already come up.
    const out = rollOn(table, all, Math.random, scope || undefined, readPicks(worldId));
    writePicks(worldId, out.picks);
    setLast({ table, out });
    setBoxOpen(false);
    setShowSteps(false);
    setError("");
    remember(table.name, out.text);
  };
  const treasureTable = all.find(isTreasure);
  const scrollTo = useCallback((el: HTMLDivElement | null) => el?.scrollIntoView({ block: "nearest", behavior: "smooth" }), []);

  const save = (item: { id: string; table: string; text: string }, type: string) => {
    const name = nameFromResult(item.text) || item.table;
    if (preview) {
      setSaved((s) => ({ ...s, [item.id]: { id: "", type } }));
      return;
    }
    setError("");
    start(async () => {
      try {
        const e = await createStub({ worldId, type, name, summary: plainResult(item.text).slice(0, 500), tags: ["rolled"] });
        setSaved((s) => ({ ...s, [item.id]: { id: e.id, type } }));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Couldn't save it");
      }
    });
  };

  const clearHistory = () => writeHistory(historyKey, []);

  const lastId = last ? history[0]?.id : undefined;
  // The roll on screen isn't repeated in the history (note #431).
  const older = lastId ? history.slice(1) : history;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        {scopes.length > 0 && (
          <label className="flex max-w-xs flex-col gap-1 text-sm font-medium">
            Rolling in
            <select className={select} value={scope} onChange={(e) => setScope(e.target.value)}>
              <option value="">The whole world</option>
              {scopes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <TableGroup title="Your tables" tables={yours} all={all} scope={scope || undefined} onRoll={doRoll} worldId={worldId} preview={preview} scopeName={scopeName} />
        <TableGroup title="Built in" tables={builtIn} all={all} scope={scope || undefined} onRoll={doRoll} worldId={worldId} preview={preview} scopeName={scopeName} />
        {picks.results.length > 0 && (
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted" data-testid="session-picks">
            {picks.results.length} drawn this session. They won&rsquo;t come up again until a list runs out.
            <button type="button" className="min-h-9 font-medium text-accent hover:underline" onClick={() => writePicks(worldId, null)}>
              Start fresh
            </button>
          </p>
        )}
      </section>

      {boxOpen && treasureTable && (
        <div ref={scrollTo} className="scroll-mt-4">
        <TreasureBox options={options} onChange={changeOptions} onDraw={(o) => drawT(treasureTable, o)} onClose={() => setBoxOpen(false)} />
        </div>
      )}

      {last && (
        <section aria-live="polite" className="flex flex-col gap-3 rounded-lg border border-accent bg-accent-soft p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="eyebrow">{last.table.name}</h2>
            {last.treasure ? (
              <span className="flex gap-3">
                <button type="button" className="text-sm text-accent underline" onClick={() => setBoxOpen(true)}>
                  Change options
                </button>
                <button type="button" className="text-sm text-accent underline" onClick={() => drawT(last.table, last.treasure!.options)}>
                  Draw again
                </button>
              </span>
            ) : (
              <button type="button" className="text-sm text-accent underline" onClick={() => doRoll(last.table)}>
                Roll again
              </button>
            )}
          </div>
          {last.treasure ? (
            <TreasureResultView label={treasureLabel(last.treasure.options)} lines={last.treasure.lines} valueGp={last.treasure.valueGp} />
          ) : (
            <p className="text-xl leading-snug font-medium" data-testid="roll-result">
              {plainResult(last.out.text)}
            </p>
          )}
          {lastId && <SaveRow item={history[0]} saved={saved[lastId]} pending={pending} onSave={save} worldId={worldId} />}
          {last.out.steps.length > 1 && (
            <button type="button" className="self-start text-sm text-muted underline" aria-expanded={showSteps} onClick={() => setShowSteps((s) => !s)}>
              {showSteps ? "Hide" : "Show"} the {last.out.steps.length} parts
            </button>
          )}
          {showSteps && (
            <ol className="flex flex-col gap-1 text-sm">
              {last.out.steps.map((s, i) => (
                <li key={i} style={{ paddingLeft: `${s.depth}rem` }}>
                  <span className="font-medium">{s.table}</span>: {plainResult(s.result)}
                </li>
              ))}
            </ol>
          )}
          {error && (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          )}
        </section>
      )}

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="eyebrow">Roll history</h2>
          {history.length > 0 && (
            <button type="button" className="text-sm text-muted underline" onClick={clearHistory}>
              Clear
            </button>
          )}
        </div>
        {older.length === 0 ? (
          <p className="text-sm text-muted">{history.length ? "Earlier rolls land here, newest first." : "Rolls you make land here, newest first. They stay on this device."}</p>
        ) : (
          <HistoryList count={older.length}>
            {older.map((h) => (
              <li key={h.id} className="flex flex-col gap-1 p-3">
                <p className="text-sm">
                  <span className="text-muted">{h.table} · {new Date(h.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
                  <br />
                  {plainResult(h.text)}
                </p>
                <SaveRow item={h} saved={saved[h.id]} pending={pending} onSave={save} worldId={worldId} small />
              </li>
            ))}
          </HistoryList>
        )}
      </section>

      <PasteTable worldId={worldId} places={places} preview={preview} onLocal={(t) => setLocal((l) => [...l, t])} />
    </div>
  );
}

/**
 * Earlier rolls: the three newest show, the rest scroll inside the box (note #431), so the
 * history never pushes the page down. The box's height is measured to end after the third roll.
 */
function HistoryList({ count, children }: { count: number; children: React.ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);
  const [max, setMax] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const third = el.children[2] as HTMLElement | undefined;
      setMax(third && el.children.length > 3 ? third.offsetTop + third.offsetHeight + 2 : undefined);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [count]);
  return (
    <div className="flex flex-col gap-1">
      <ul
        ref={ref}
        aria-label="Earlier rolls"
        tabIndex={count > 3 ? 0 : undefined}
        style={{ maxHeight: max }}
        className={`relative flex flex-col divide-y divide-border overscroll-contain rounded-lg border border-border bg-surface ${count > 3 ? "overflow-y-auto" : ""}`}
      >
        {children}
      </ul>
    </div>
  );
}

function TableGroup({
  title,
  tables,
  all,
  scope,
  onRoll,
  worldId,
  preview,
  scopeName,
}: {
  title: string;
  tables: RandomTable[];
  all: RandomTable[];
  scope?: string;
  onRoll: (t: RandomTable) => void;
  worldId: string;
  preview: boolean;
  scopeName: (id?: string) => string | undefined;
}) {
  if (!tables.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <h2 className="eyebrow">{title}</h2>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {tables.map((t) => {
          const n = parseEntries(t.rows).entries.length;
          const results = n ? resultCount(t, all, scope) : 0;
          const where = scopeName(t.where);
          return (
            <li key={t.id} className="flex flex-col">
              <button
                type="button"
                onClick={() => onRoll(t)}
                disabled={!n}
                className="flex min-h-14 flex-col items-start justify-center rounded-lg border border-border bg-surface px-3 py-2 text-left hover:border-accent disabled:opacity-50"
              >
                <span className="font-medium">{t.name}</span>
                <span className="text-xs text-muted">
                  {t.builtIn && t.name === "Treasure" ? "Set options, then draw" : results > n ? `${results.toLocaleString()} possible` : `${n} ${n === 1 ? "entry" : "entries"}`}
                  {where ? ` · ${where}` : ""}
                </span>
              </button>
              {!t.builtIn && !preview && !t.id.startsWith("local:") && (
                <Link href={`/w/${worldId}/lore/${t.id}/edit`} className="mt-0.5 self-end text-xs text-muted underline">
                  Edit
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SaveRow({
  item,
  saved,
  pending,
  onSave,
  worldId,
  small = false,
}: {
  item: HistoryItem;
  saved?: { id: string; type: string };
  pending: boolean;
  onSave: (item: HistoryItem, type: string) => void;
  worldId: string;
  small?: boolean;
}) {
  if (saved) {
    const label = SAVE_AS.find((s) => s.type === saved.type)?.label ?? "entry";
    return saved.id ? (
      <Link href={`/w/${worldId}/lore/${saved.id}`} className="text-sm text-good underline">
        Saved as {label.toLowerCase()}. Open it
      </Link>
    ) : (
      <p className="text-sm text-good">Saved as {label.toLowerCase()} (preview).</p>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-sm text-muted">Save as</span>
      {SAVE_AS.map((s) => (
        <button key={s.type} type="button" disabled={pending} onClick={() => onSave(item, s.type)} className={`${buttonQuiet} ${small ? "min-h-8 px-2 text-xs" : "min-h-9 px-3"}`}>
          {s.label}
        </button>
      ))}
    </div>
  );
}

function PasteTable({ worldId, places, preview, onLocal }: { worldId: string; places: Place[]; preview: boolean; onLocal: (t: RandomTable) => void }) {
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [where, setWhere] = useState("");
  const [done, setDone] = useState<{ name: string; id?: string } | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const rows = fromPaste(text);
  const count = parseEntries(rows).entries.length;

  const create = () => {
    const n = name.trim();
    if (!n || !count) return;
    setError("");
    if (preview) {
      onLocal({ id: `local:${Date.now()}`, name: n, rows, where: where || undefined });
      setDone({ name: n });
      setName("");
      setText("");
      return;
    }
    start(async () => {
      try {
        const e = await createStub({ worldId, type: "random_table", name: n, fields: { rows, where } });
        onLocal({ id: e.id, name: n, rows, where: where || undefined });
        setDone({ name: n, id: e.id });
        setName("");
        setText("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Couldn't create it");
      }
    });
  };

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <h2 className="eyebrow">Paste a list to make a table</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Table name
          <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Market stalls" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Only in
          <select className={select} value={where} onChange={(e) => setWhere(e.target.value)}>
            <option value="">The whole world</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.type === "culture" ? "culture" : "place"})
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Entries
        <textarea
          className={`${textarea} font-mono sm:text-sm`}
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"One per line. Numbers and bullets are fine.\n3x A gull steals your lunch\nA fisherman named {{table:Names}}\n1d4 smugglers, nervous"}
        />
      </label>
      {!preview && (
        <FieldAi
          label="Table entries"
          cta={text.trim() ? "Add more entries with AI" : "Fill the table with AI"}
          input={() => {
            const place = places.find((p) => p.id === where)?.name;
            return {
              worldId,
              kind: "Random table the DM rolls on at the table",
              name: name || "(not named yet)",
              summary: "",
              known: Object.fromEntries([["Only used in", place ?? "the whole world"], ["Entries already in the table", text.slice(0, 2000)]].filter(([, v]) => v)),
              ask: [
                {
                  key: "entries",
                  label: "Table entries",
                  hint: tableHint(name),
                  secret: false,
                  long: true,
                },
              ],
            };
          }}
          onPick={(t) => setText((cur) => [cur.trim(), t.trim()].filter(Boolean).join("\n"))}
          view={(t) => {
            const lines = t.split("\n").map((l) => l.trim()).filter(Boolean);
            return lines.length > 1 ? { gist: `${lines[0]} (and ${lines.length - 1} more)` } : {};
          }}
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={button} disabled={pending || !name.trim() || !count} onClick={create}>
          Create table
        </button>
        {count > 0 && <span className="text-sm text-muted">{count} entries</span>}
      </div>
      {done && (
        <p className="text-sm text-good">
          Made “{done.name}”. It’s in Your tables.{" "}
          {done.id && (
            <Link className="underline" href={`/w/${worldId}/lore/${done.id}/edit`}>
              Edit it
            </Link>
          )}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </section>
  );
}
