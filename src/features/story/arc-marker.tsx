import Link from "next/link";
import type { StoryRow } from "@/features/sessions/prep";
import { setPartyBeat } from "./actions";
import { storylineLanes } from "./living";

/**
 * Debrief step (T-03.01.04): where is the party on each arc now? Moving the marker marks the
 * old beat done and records the session on the new one.
 */
export function ArcMarker({ worldId, campaignId, rows, sessionNumber }: { worldId: string; campaignId: string; rows: StoryRow[]; sessionNumber: number }) {
  const lanes = storylineLanes(rows).filter((l) => l.id && ["active", "planned", ""].includes(l.status) && l.beats.length > 0);
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4" aria-labelledby="arc-marker">
      <div>
        <h2 id="arc-marker" className="text-lg font-semibold">Story arcs</h2>
        <p className="text-sm text-muted">Did the party reach a new beat this session? Move the marker; the old beat is marked done.</p>
      </div>
      {lanes.length === 0 ? (
        <p className="text-sm text-muted">
          No arcs with beats yet. <Link href={`/w/${worldId}/c/${campaignId}/story/arcs`} className="underline">Add them on the Arcs page.</Link>
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {lanes.map((l) => {
            const here = l.beats.find((b) => b.here);
            const options = l.beats.filter((b) => b.status !== "skipped");
            const next = options.find((b) => b.order > (here?.order ?? -1) && b.status !== "done") ?? options[0];
            return (
              <li key={l.id} className="flex flex-col gap-2">
                <div className="text-sm">
                  <span className="font-medium">{l.name}</span>
                  <span className="text-muted"> · party is at {here ? `“${here.name}”` : "no beat yet"}</span>
                </div>
                <form action={setPartyBeat} className="flex flex-wrap gap-2">
                  <input type="hidden" name="arcId" value={l.id} />
                  <input type="hidden" name="session" value={sessionNumber} />
                  <label className="sr-only" htmlFor={`beat-${l.id}`}>New beat for {l.name}</label>
                  <select id={`beat-${l.id}`} name="beatId" defaultValue={next?.id} className="min-h-11 sm:min-h-9 min-w-0 flex-1 rounded-md border border-border bg-surface px-2 text-base sm:text-sm text-text">
                    {options.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.status || "planned"})
                      </option>
                    ))}
                  </select>
                  <button className="min-h-11 sm:min-h-9 shrink-0 rounded-md border border-border px-3 text-sm hover:bg-surface-2">Party moved here</button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
