"use client";

import Link from "next/link";
import { useState } from "react";
import type { entityTimeline } from "./entity-timeline";

type Timeline = ReturnType<typeof entityTimeline>;

const ROLE: Record<string, string> = {
  met: "Met",
  fought: "Fought",
  revealed: "Revealed",
  found: "Found",
  advanced: "Advanced",
  visited: "Visited",
  mentioned: "Mentioned",
  note: "Note",
  reveal: "Reveal",
  moment: "Moment",
  roll: "Roll",
  improvised: "Improvised",
  combat: "Combat",
  loot: "Loot",
  thread: "Thread",
  clue: "Clue",
};

/**
 * Per-entity timeline (T-02.06.04): "In the world" on the in-world calendar, and "At the table"
 * session by session. Opens on whichever side has something.
 */
export function EntityTimeline({ worldId, entityId, name, timeline }: { worldId: string; entityId: string; name: string; timeline: Timeline }) {
  const { world, undatedEvents, table, summary } = timeline;
  const hasWorld = world.length + undatedEvents.length > 0;
  const [tab, setTab] = useState<"table" | "world">(table.length || !hasWorld ? "table" : "world");
  if (!hasWorld && !table.length) return null;
  const sessionHref = (campaignId: string, id: string) => `/w/${worldId}/c/${campaignId}/s/${id}/log`;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="timeline-h">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="timeline-h" className="eyebrow">
          Timeline
        </h2>
        <div role="tablist" aria-label={`Timeline of ${name}`} className="flex rounded-md border border-border text-sm">
          {(
            [
              ["table", `At the table${table.length ? ` (${table.length})` : ""}`],
              ["world", `In the world${hasWorld ? ` (${world.length + undatedEvents.length})` : ""}`],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-9 px-3 ${tab === k ? "bg-accent-soft font-medium" : "text-muted hover:text-text"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "table" && (
        <div role="tabpanel" aria-label="At the table" className="flex flex-col gap-2">
          {summary ? (
            <p className="text-sm">
              Appeared in {summary.sessions.length === 1 ? "session" : "sessions"} {summary.sessions.join(", ")}
              <span className="text-muted">
                {" "}
                · first {summary.firstWord} in {summary.first} · last seen in {summary.last}
              </span>
            </p>
          ) : (
            <p className="text-sm text-muted">Not in any session log yet.</p>
          )}
          <ol className="flex flex-col gap-2">
            {table.map((t) => (
              <li key={t.session.id} className="flex flex-col gap-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
                <div className="flex flex-wrap items-baseline gap-2">
                  <Link href={sessionHref(t.session.campaign_id, t.session.id)} className="font-medium hover:underline">
                    Session {t.session.number}
                    {t.session.title ? `: ${t.session.title}` : ""}
                  </Link>
                  {t.session.in_world_date && <span className="text-xs text-muted">{t.session.in_world_date}</span>}
                  {t.roles.map((r) => (
                    <span key={r} className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">
                      {ROLE[r] ?? r}
                    </span>
                  ))}
                </div>
                {t.notes.length > 0 && (
                  <ul className="flex flex-col gap-0.5">
                    {t.notes.map((n, i) => (
                      <li key={i}>
                        <span className="text-xs text-muted">{ROLE[n.kind] ?? n.kind}:</span> {n.text}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}

      {tab === "world" && (
        <div role="tabpanel" aria-label="In the world" className="flex flex-col gap-2">
          {!hasWorld && (
            <p className="text-sm text-muted">
              No events yet. Add an event with this entry as its place, or @-mention it in “Who was involved”.
            </p>
          )}
          <ol className="relative flex flex-col gap-3 border-l-2 border-border pl-4">
            {world.map((w) => (
              <li key={`${w.kind}-${w.id}`} className="relative text-sm">
                <span aria-hidden className={`absolute top-1.5 -left-[1.4rem] size-3 rounded-full border-2 border-surface ${w.kind === "session" ? "bg-accent" : "bg-muted"}`} />
                <p className="text-xs text-muted">
                  {w.when}
                  {w.status && w.kind === "event" && w.status !== "happened" ? ` · ${w.status}` : ""}
                </p>
                {w.kind === "session" && w.campaignId ? (
                  <Link href={sessionHref(w.campaignId, w.id)} className="font-medium hover:underline">
                    {w.name}
                  </Link>
                ) : (
                  <Link href={`/w/${worldId}/lore/${w.id}`} className="font-medium hover:underline">
                    {w.name}
                  </Link>
                )}
                {w.summary && <p className="text-muted">{w.summary}</p>}
              </li>
            ))}
          </ol>
          {undatedEvents.length > 0 && (
            <p className="text-sm text-muted">
              No date yet:{" "}
              {undatedEvents.map((e, i) => (
                <span key={e.id}>
                  {i > 0 && ", "}
                  <Link className="underline" href={`/w/${worldId}/lore/${e.id}`}>
                    {e.name}
                  </Link>
                </span>
              ))}
            </p>
          )}
          {world.some((w) => w.kind === "event") && (
            <Link href={`/w/${worldId}/build/timeline?about=${entityId}`} className="self-start text-sm text-muted underline">
              See these on the world timeline
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
