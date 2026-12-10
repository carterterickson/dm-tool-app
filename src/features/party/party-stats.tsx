"use client";

import { useState, useTransition } from "react";
import { button, buttonQuiet, textarea } from "@/components/ui/styles";
import {
  SAVE_ABILITIES,
  SAVE_NOTES_MAX,
  formatSaves,
  parseSaves,
} from "@/features/players/aids";
import { savePartyStats } from "./actions";
import { STAT_KEYS, parseParty, type StatKey, type Stats } from "./quick-stats";

/** `sheet`: the numbers from the player's own sheet (card #534); those PCs show read-only. */
type Pc = {
  id: string;
  name: string;
  fields: Record<string, string>;
  sheet?: Stats;
};

const cell =
  "min-h-10 w-full min-w-0 rounded-md border border-border bg-surface px-2 text-center font-mono text-base text-text sm:text-sm";

/** One form for the whole party's numbers, with paste-to-fill (T-12.07.01). */
export function PartyStats({
  worldId,
  pcs,
  preview = false,
}: {
  worldId: string;
  pcs: Pc[];
  preview?: boolean;
}) {
  const start0 = () =>
    Object.fromEntries(
      pcs.map((p) => [
        p.id,
        Object.fromEntries(
          STAT_KEYS.map(({ key }) => [key, p.fields[key] ?? ""]),
        ) as Stats,
      ]),
    );
  const [values, setValues] = useState<Record<string, Stats>>(start0);
  const [dirty, setDirty] = useState(false);
  const [paste, setPaste] = useState("");
  const [msg, setMsg] = useState("");
  // Bumped by "Fill the form" so the save boxes re-read the pasted line.
  const [filled, setFilled] = useState(0);
  const [pending, start] = useTransition();

  if (!pcs.length)
    return (
      <p className="text-sm text-muted">Add the party’s characters first.</p>
    );

  const set = (id: string, key: StatKey, v: string) => {
    setValues((all) => ({ ...all, [id]: { ...all[id], [key]: v } }));
    setDirty(true);
    setMsg("");
  };

  const fill = () => {
    const rows = parseParty(paste, pcs);
    const hit = rows.filter((r) => r.id);
    setValues((all) => {
      const next = { ...all };
      for (const r of hit) next[r.id!] = { ...next[r.id!], ...r.stats };
      return next;
    });
    setFilled((n) => n + 1);
    const missed = rows.filter((r) => !r.id).map((r) => r.name);
    setDirty(hit.length > 0 || dirty);
    setMsg(
      `Filled ${hit.length} ${hit.length === 1 ? "character" : "characters"}.${missed.length ? ` No PC named ${missed.join(", ")}.` : ""} Check, then save.`,
    );
  };

  const save = () => {
    const rows = pcs
      .filter((p) => !p.sheet)
      .map((p) => ({ id: p.id, stats: values[p.id] }));
    if (preview) {
      setDirty(false);
      setMsg("Saved (preview).");
      return;
    }
    start(async () => {
      try {
        const n = await savePartyStats({ worldId, rows });
        setDirty(false);
        setMsg(
          `Saved ${n} characters. The party strip and initiative use these now.`,
        );
      } catch (e) {
        setMsg(e instanceof Error ? e.message : "Couldn't save");
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        {pcs.map((p) =>
          p.sheet ? (
            <FromSheet key={p.id} name={p.name} stats={p.sheet} />
          ) : (
            <fieldset
              key={p.id}
              className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3"
            >
              <legend className="px-1 text-sm font-medium">{p.name}</legend>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                {STAT_KEYS.filter(({ key }) => key !== "saves").map(
                  ({ key, label, short }) => (
                    <label
                      key={key}
                      className="flex flex-col gap-0.5 text-xs text-muted"
                    >
                      <span title={label}>{short}</span>
                      <input
                        aria-label={`${label} for ${p.name}`}
                        className={cell}
                        inputMode="numeric"
                        value={values[p.id]?.[key] ?? ""}
                        onChange={(e) => set(p.id, key, e.target.value)}
                      />
                    </label>
                  ),
                )}
              </div>
              <SaveBoxes
                key={`${p.id}-${filled}`}
                name={p.name}
                line={values[p.id]?.saves ?? ""}
                onChange={(v) => set(p.id, "saves", v)}
              />
            </fieldset>
          ),
        )}
      </div>
      {pcs.some((p) => !p.sheet) && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={button}
            disabled={pending || !dirty}
            onClick={save}
          >
            Save party stats
          </button>
          {msg && (
            <p role="status" className="text-sm text-muted">
              {msg}
            </p>
          )}
        </div>
      )}
      {pcs.some((p) => !p.sheet) && (
        <details className="rounded-lg border border-border bg-surface p-4">
          <summary className="cursor-pointer text-sm font-medium">
            Paste stats instead
          </summary>
          <div className="mt-2 flex flex-col gap-2">
            <label className="flex flex-col gap-1 text-sm">
              One character per line
              <textarea
                className={`${textarea} font-mono sm:text-sm`}
                rows={4}
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
                placeholder={
                  "Rook: AC 18, HP 31, Init +1, PP 13, Speed 30, Saves Str +5 Con +4\nMira: AC 13, HP 24, Init +2, PP 11"
                }
              />
            </label>
            <button
              type="button"
              className={`${buttonQuiet} min-h-9 self-start px-3`}
              disabled={!paste.trim()}
              onClick={fill}
            >
              Fill the form
            </button>
          </div>
        </details>
      )}
    </div>
  );
}

/** A PC whose player keeps a sheet: the numbers come from it and change when the player's do. */
function FromSheet({ name, stats }: { name: string; stats: Stats }) {
  return (
    <section
      aria-label={`${name}: from the player's sheet`}
      className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium">{name}</h3>
        <span className="rounded-full bg-accent-soft px-2 text-xs font-semibold">
          From the player&apos;s sheet
        </span>
      </div>
      <dl className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {STAT_KEYS.filter(({ key }) => key !== "saves").map(
          ({ key, label, short }) => (
            <div key={key} className="flex flex-col gap-0.5 text-xs text-muted">
              <dt title={label}>{short}</dt>
              <dd
                className="flex min-h-10 items-center justify-center rounded-md border border-border bg-surface-2 font-mono text-sm text-text"
                aria-label={`${label} for ${name}`}
              >
                {stats[key] || "–"}
              </dd>
            </div>
          ),
        )}
      </dl>
      {stats.saves && (
        <p className="text-xs text-muted">
          Saves <span className="font-mono text-text">{stats.saves}</span>
        </p>
      )}
    </section>
  );
}

/**
 * Six save boxes (STR to CHA) and a notes box, written back as the one "Str +5, Con +4" line the party
 * strip and the player's sheet already read. Same split as the player's Character page. The boxes keep
 * what's typed (a lone "-", a trailing space) and only the line is cleaned, so typing never fights back.
 */
function SaveBoxes({
  name,
  line,
  onChange,
}: {
  name: string;
  line: string;
  onChange: (line: string) => void;
}) {
  const [raw, setRaw] = useState(() => {
    const { bonus, rest } = parseSaves(line);
    return { ...bonus, rest } as Record<string, string>;
  });
  const put = (key: string, v: string) => {
    const next = { ...raw, [key]: v };
    setRaw(next);
    onChange(formatSaves(next, next.rest ?? ""));
  };
  return (
    <div
      className="grid grid-cols-3 gap-2 sm:grid-cols-[repeat(6,minmax(0,4rem))_minmax(0,1fr)]"
      role="group"
      aria-label={`Save bonuses for ${name}`}
    >
      {SAVE_ABILITIES.map((a) => (
        <label key={a.key} className="flex flex-col gap-0.5 text-xs text-muted">
          <abbr title={a.name} className="no-underline">
            {a.label} save
          </abbr>
          <input
            aria-label={`${a.name} save for ${name}`}
            className={cell}
            maxLength={3}
            value={raw[a.key] ?? ""}
            onChange={(e) => put(a.key, e.target.value)}
          />
        </label>
      ))}
      <label className="col-span-3 flex flex-col gap-0.5 text-xs text-muted sm:col-span-1">
        Save notes
        <input
          aria-label={`Save notes for ${name}`}
          className={`${cell} text-left font-sans`}
          maxLength={SAVE_NOTES_MAX}
          value={raw.rest ?? ""}
          onChange={(e) => put("rest", e.target.value)}
        />
      </label>
    </div>
  );
}
