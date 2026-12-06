import Link from "next/link";
import { formatDate, parseDate, readCalendar } from "../calendar";
import { aboutEntity, autoZoom, buildTimeline, groupTimeline, type TimelineSession, type Zoom } from "../timeline";
import { Chip, Empty, EntityName, SectionHead, type WbRow } from "../ui";

const ZOOMS: Zoom[] = ["century", "decade", "year", "month"];

/** World history and play on one line (T-02.06.02, T-02.06.03, T-02.06.04). */
export function TimelineView({ worldId, rows, sessions, zoom, about, base }: { worldId: string; rows: WbRow[]; sessions: TimelineSession[]; zoom?: string; about?: string; base: string }) {
  const calRow = rows.find((r) => r.type === "calendar");
  const cal = readCalendar(calRow?.fields ?? {});
  const today = parseDate(cal, calRow?.fields.today);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const allEvents = rows.filter((r) => r.type === "event");
  const events = about ? aboutEntity(allEvents, about) : allEvents;
  const { items, undated } = buildTimeline(cal, events, about ? [] : sessions, today?.year);
  const z = (ZOOMS as string[]).includes(zoom ?? "") ? (zoom as Zoom) : autoZoom(items);
  const groups = groupTimeline(items, z, cal);
  const q = (next: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { zoom: z, about, ...next };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    return `${base}?${p}`;
  };

  return (
    <div className="flex flex-col gap-4">
      <SectionHead title="Events" worldId={worldId} type="event" count={allEvents.length} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Zoom" className="flex rounded-md border border-border">
          {ZOOMS.map((x) => (
            <Link key={x} href={q({ zoom: x })} aria-current={x === z ? "true" : undefined} className={`px-3 py-1.5 text-sm capitalize ${x === z ? "bg-accent-soft font-medium" : "text-muted hover:text-text"}`}>
              {x === "century" ? "Centuries" : x === "decade" ? "Decades" : x === "year" ? "Years" : "Months"}
            </Link>
          ))}
        </nav>
        {about && (
          <p className="text-sm">
            Only events about <span className="font-medium">{byId.get(about)?.name ?? "this entry"}</span>{" "}
            <Link href={q({ about: undefined })} className="text-accent underline">
              show all
            </Link>
          </p>
        )}
        {!calRow && (
          <Link href={`${base.replace(/timeline$/, "calendar")}`} className="text-sm text-accent underline">
            Set up a calendar for month names
          </Link>
        )}
      </div>

      {items.length === 0 && <Empty>Nothing dated yet. Add an event with a date like “3 Harvest 1203” or just “1050”. Sessions with an in-world date show up here too.</Empty>}

      <ol className="relative flex flex-col gap-4 border-l-2 border-border pl-4">
        {groups.map((g, gi) => {
          const showEra = gi === 0 || groups[gi - 1].era !== g.era;
          return (
            <li key={gi} className="flex flex-col gap-2">
              {showEra && g.era && <p className="-ml-4 -translate-x-px border-l-2 border-accent pl-3 text-xs font-semibold tracking-wide text-accent uppercase">{g.era}</p>}
              <h3 className="text-sm font-semibold text-muted">{g.bucket}</h3>
              <ul className="flex flex-col gap-1.5">
                {g.items.map((it) => {
                  const place = it.placeId ? byId.get(it.placeId) : undefined;
                  return (
                    <li key={it.id} className="relative rounded-md border border-border bg-surface px-3 py-2">
                      <span aria-hidden className={`absolute top-3.5 -left-[1.4rem] size-2.5 rounded-full border-2 border-bg ${it.kind === "session" ? "bg-pc" : "bg-accent"}`} />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {it.kind === "event" ? <EntityName worldId={worldId} row={{ id: it.id, name: it.name, type: "event" }} /> : <span className="font-medium text-pc">▸ {it.name}</span>}
                        <span className="font-mono text-xs text-muted">
                          {formatDate(cal, it.start)}
                          {it.end && ` → ${formatDate(cal, it.end)}`}
                        </span>
                      </div>
                      {(it.summary || place || (it.status && it.status !== "happened" && it.kind === "event")) && (
                        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted">
                          {it.summary}
                          {place && <span>· {place.name}</span>}
                          {it.kind === "event" && it.status && it.status !== "happened" && <Chip>{it.status}</Chip>}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>

      {undated.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold text-muted">Dates the calendar couldn’t read ({undated.length})</h3>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
            {undated.map((u) => (
              <li key={u.id}>{u.kind === "event" ? <EntityName worldId={worldId} row={{ id: u.id, name: u.name, type: "event" }} /> : u.name}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
