"use client";

import { useState, useTransition } from "react";
import { buttonQuiet, input } from "@/components/ui/styles";
import type { StoryRow } from "@/features/sessions/prep";
import { hearRumor } from "./actions";
import { AiAdd } from "./ai-add";
import { parseRumor, type Truth } from "./ai-parse";
import { rollRumor, rumorTable, type RumorOption } from "./living";

/** Location rumor table with a roll button (T-07.05.02); rolling marks the rumor heard. */
export function RumorRoller({ worldId, campaignId, rows, places, preview }: { worldId: string; campaignId: string; rows: StoryRow[]; places: { id: string; name: string }[]; preview?: boolean }) {
  const [place, setPlace] = useState("");
  const [rolled, setRolled] = useState<RumorOption | null>(null);
  const [heard, setHeard] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const table = rumorTable(rows, place || null).filter((o) => !heard.has(o.key));

  function roll() {
    const r = rollRumor(table);
    setRolled(r);
    if (!r || preview) {
      if (r) setHeard((h) => new Set(h).add(r.key));
      return;
    }
    start(async () => {
      const source = r.key.startsWith("event-") || r.key.startsWith("secret-") ? r.key.split("-").slice(1).join("-") : null;
      await hearRumor({ worldId, campaignId, rumorId: r.rumorId, text: r.text, truth: r.truth, where: place || null, source });
      setHeard((h) => new Set(h).add(r.key));
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-medium">
          Where are they?
          <select value={place} onChange={(e) => { setPlace(e.target.value); setRolled(null); }} className={input}>
            <option value="">Anywhere</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={roll} disabled={pending || table.length === 0} className={buttonQuiet}>
          Roll a rumor ({table.length})
        </button>
      </div>
      {rolled && (
        <p role="status" className="rounded-md border border-accent bg-accent-soft p-2 text-sm">
          “{rolled.text}”
          <span className="ml-2 text-xs text-dm-only">({rolled.truth}, from {rolled.from})</span>
        </p>
      )}
      <ul className="flex flex-col gap-1 text-sm" aria-label="Rumor table">
        {table.map((o, i) => (
          <li key={o.key} className="flex gap-2">
            <span className="w-6 shrink-0 text-right font-mono text-xs text-muted">{i + 1}</span>
            <span className="flex-1">{o.text}</span>
            <span className="shrink-0 text-xs text-dm-only">{o.truth}</span>
          </li>
        ))}
        {table.length === 0 && <li className="text-muted">No unheard rumors here. A world turn makes new ones.</li>}
      </ul>
      <AiAdd
        key={place}
        worldId={worldId}
        campaignId={campaignId}
        type="rumor"
        label="Rumor"
        cta={`Suggest rumors${place ? ` for ${places.find((p) => p.id === place)?.name ?? "here"}` : ""} with AI`}
        hint="One rumor the party could overhear, in the words a local would use (one or two sentences), then | and whether it is true, partly or false. Tie it to an open thread, faction, secret or person in the campaign by name. Mix them: at least one true, one partly true, one false that still points somewhere useful."
        context={() => ({
          kind: "Rumor for the rumor table",
          name: place ? `Rumors heard in ${places.find((p) => p.id === place)?.name ?? "this place"}` : "Rumors heard anywhere",
          summary: "",
          known: (table.length ? { "Rumors already on the table": table.map((o) => o.text).join("; ").slice(0, 2000) } : {}) as Record<string, string>,
        })}
        parse={(o) => {
          const { text, truth } = parseRumor(o);
          return { name: text, fields: { truth, where: place } };
        }}
        view={(o) => {
          const { text, truth } = parseRumor(o);
          return { tag: <TruthTag truth={truth} />, text };
        }}
        preview={preview}
      />
    </div>
  );
}

const TRUTH: Record<Truth, { label: string; className: string }> = {
  true: { label: "True", className: "border-good/40 bg-good/10 text-good" },
  partly: { label: "Partly", className: "border-warn/40 bg-warn/10 text-warn" },
  false: { label: "False", className: "border-bad/40 bg-bad/10 text-bad" },
};

/** Whether a rumor is true, readable before "Read all" (note #428). */
export function TruthTag({ truth }: { truth: Truth }) {
  const t = TRUTH[truth];
  return <span className={`mr-2 inline-block w-14 rounded border px-1 text-center text-xs font-semibold ${t.className}`}>{t.label}</span>;
}
