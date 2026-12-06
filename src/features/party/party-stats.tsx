"use client";

import { useState, useTransition } from "react";
import { button, buttonQuiet, textarea } from "@/components/ui/styles";
import { savePartyStats } from "./actions";
import { STAT_KEYS, parseParty, type StatKey, type Stats } from "./quick-stats";

type Pc = { id: string; name: string; fields: Record<string, string> };

const cell = "min-h-10 w-full min-w-0 rounded-md border border-border bg-surface px-2 text-center font-mono text-sm text-text";

/** One form for the whole party's numbers, with paste-to-fill (T-12.07.01). */
export function PartyStats({ worldId, pcs, preview = false }: { worldId: string; pcs: Pc[]; preview?: boolean }) {
  const start0 = () => Object.fromEntries(pcs.map((p) => [p.id, Object.fromEntries(STAT_KEYS.map(({ key }) => [key, p.fields[key] ?? ""])) as Stats]));
  const [values, setValues] = useState<Record<string, Stats>>(start0);
  const [dirty, setDirty] = useState(false);
  const [paste, setPaste] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  if (!pcs.length) return <p className="text-sm text-muted">Add the party’s characters first.</p>;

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
    const missed = rows.filter((r) => !r.id).map((r) => r.name);
    setDirty(hit.length > 0 || dirty);
    setMsg(`Filled ${hit.length} ${hit.length === 1 ? "character" : "characters"}.${missed.length ? ` No PC named ${missed.join(", ")}.` : ""} Check, then save.`);
  };

  const save = () => {
    const rows = pcs.map((p) => ({ id: p.id, stats: values[p.id] }));
    if (preview) {
      setDirty(false);
      setMsg("Saved (preview).");
      return;
    }
    start(async () => {
      try {
        const n = await savePartyStats({ worldId, rows });
        setDirty(false);
        setMsg(`Saved ${n} characters. The party strip and initiative use these now.`);
      } catch (e) {
        setMsg(e instanceof Error ? e.message : "Couldn't save");
      }
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        {pcs.map((p) => (
          <fieldset key={p.id} className="grid grid-cols-4 gap-2 rounded-lg border border-border bg-surface p-3 sm:grid-cols-8">
            <legend className="px-1 text-sm font-medium">{p.name}</legend>
            {STAT_KEYS.map(({ key, label, short }) => (
              <label key={key} className={`flex flex-col gap-0.5 text-xs text-muted ${key === "saves" ? "col-span-4 sm:col-span-1" : ""}`}>
                <span title={label}>{short}</span>
                <input
                  aria-label={`${label} for ${p.name}`}
                  className={`${cell} ${key === "saves" ? "text-left" : ""}`}
                  inputMode={key === "saves" ? "text" : "numeric"}
                  value={values[p.id]?.[key] ?? ""}
                  onChange={(e) => set(p.id, key, e.target.value)}
                />
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={button} disabled={pending || !dirty} onClick={save}>
          Save party stats
        </button>
        {msg && (
          <p role="status" className="text-sm text-muted">
            {msg}
          </p>
        )}
      </div>
      <details className="rounded-lg border border-border bg-surface p-4">
        <summary className="cursor-pointer text-sm font-medium">Paste stats instead</summary>
        <div className="mt-2 flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm">
            One character per line
            <textarea
              className={`${textarea} font-mono text-sm`}
              rows={4}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder={"Rook: AC 18, HP 31, Init +1, PP 13, Speed 30, Saves Str +5 Con +4\nMira: AC 13, HP 24, Init +2, PP 11"}
            />
          </label>
          <button type="button" className={`${buttonQuiet} min-h-9 self-start px-3`} disabled={!paste.trim()} onClick={fill}>
            Fill the form
          </button>
        </div>
      </details>
    </div>
  );
}
