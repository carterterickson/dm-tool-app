import Link from "next/link";
import { Markdown, type Resolver } from "@/lib/markdown";
import type { SecretView, StoryRow, ThreadView } from "./prep";

/**
 * Next-session page (F-04.02): everything Carter needs before prep, with no typing.
 * Last recap and notes, where the party is, hot and stale threads, unrevealed secrets,
 * and a block per PC.
 */
export function NextSession({
  worldId,
  campaignId,
  last,
  lastNotes,
  location,
  inWorldDate,
  threads,
  secrets,
  pcs,
  pcNotes,
  resolve,
}: {
  worldId: string;
  campaignId: string;
  last: { number: number; title: string; recap: string } | null;
  lastNotes: { kind: string; text: string }[];
  location: { id: string; name: string } | null;
  inWorldDate: string;
  threads: ThreadView[];
  secrets: SecretView[];
  pcs: StoryRow[];
  /** Per-PC notes: absent or late last time, needs a spotlight moment (T-04.02.06). */
  pcNotes?: Record<string, string[]>;
  resolve: Resolver;
}) {
  const href = (id: string) => `/w/${worldId}/lore/${id}`;
  const hot = threads.filter((t) => t.status === "hot");
  const stale = threads.filter((t) => t.stale && t.status !== "hot");
  const open = threads.filter((t) => !t.stale && ["open", "cooling"].includes(t.status));
  const box = "flex flex-col gap-2 rounded-lg border border-border bg-surface p-4";
  const h = "eyebrow";

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <section className={`${box} md:col-span-2`} aria-label="Last time">
        <h2 className={h}>Last time{last ? ` · Session ${last.number}${last.title ? `: ${last.title}` : ""}` : ""}</h2>
        {!last && <p className="text-sm text-muted">This is the first session.</p>}
        {last && (last.recap ? <Markdown text={last.recap} resolve={resolve} className="text-sm" /> : <p className="text-sm text-muted">No recap written.</p>)}
        {lastNotes.length > 0 && (
          <ul className="flex flex-col gap-1 border-t border-border pt-2 text-sm">
            {lastNotes.slice(-8).map((n, i) => (
              <li key={i} className="flex gap-2">
                <span className="w-3 shrink-0 text-muted">{n.kind === "moment" ? "★" : "·"}</span>
                <Markdown text={n.text} resolve={resolve} className="min-w-0 flex-1" />
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm">
          <span className="text-muted">Party is at </span>
          {location ? (
            <Link href={href(location.id)} className="mention">
              {location.name}
            </Link>
          ) : (
            <span className="text-muted">(not set)</span>
          )}
          {inWorldDate && <span className="text-muted"> · {inWorldDate}</span>}
        </p>
      </section>

      <section className={box} aria-label="Threads">
        <div className="flex items-center justify-between">
          <h2 className={h}>Threads</h2>
          <Link href={`/w/${worldId}/c/${campaignId}/story`} className="text-xs text-muted hover:underline">
            All threads
          </Link>
        </div>
        {hot.length + stale.length + open.length === 0 && <p className="text-sm text-muted">No open threads. Add the questions your players are chasing.</p>}
        <ul className="flex flex-col gap-1 text-sm">
          {hot.map((t) => (
            <li key={t.id} className="flex gap-2">
              <span className="shrink-0 rounded bg-lifeline px-1.5 text-xs font-medium text-lifeline-text">hot</span>
              <Link href={href(t.id)} className="hover:underline">{t.name}</Link>
            </li>
          ))}
          {stale.map((t) => (
            <li key={t.id} className="flex gap-2">
              <span className="shrink-0 rounded bg-warn/15 px-1.5 text-xs font-medium text-warn">stale</span>
              <Link href={href(t.id)} className="hover:underline">{t.name}</Link>
              <span className="text-xs text-muted">{t.sessionsAgo === null ? "never touched" : `${t.sessionsAgo} sessions ago`}</span>
            </li>
          ))}
          {open.map((t) => (
            <li key={t.id} className="flex gap-2">
              <span className="shrink-0 rounded bg-surface-2 px-1.5 text-xs text-muted">{t.status}</span>
              <Link href={href(t.id)} className="hover:underline">{t.name}</Link>
            </li>
          ))}
        </ul>
      </section>

      <section className={`${box} border-dm-only-line`} aria-label="Unrevealed secrets">
        <h2 className={`${h} text-dm-only`}>Unrevealed secrets ({secrets.length})</h2>
        {secrets.length === 0 && <p className="text-sm text-muted">No secrets waiting. Aim for about 10.</p>}
        <ul className="flex flex-col gap-1 text-sm">
          {secrets.map((s) => (
            <li key={s.id} className="flex items-baseline gap-2">
              <span className="shrink-0 font-mono text-xs text-dm-only" title="Importance">{"●".repeat(s.importance)}</span>
              <Link href={href(s.id)} className="hover:underline">{s.name}</Link>
              {s.status === "hinted" && <span className="text-xs text-muted">hinted</span>}
              {s.clues.total > 0 && <span className="text-xs text-muted">clues {s.clues.found}/{s.clues.total}</span>}
            </li>
          ))}
        </ul>
      </section>

      <section className={`${box} md:col-span-2`} aria-label="Player characters">
        <h2 className={h}>The party</h2>
        {pcs.length === 0 && (
          <p className="text-sm text-muted">
            No PCs yet. <Link href={`/w/${worldId}/lore/new?type=pc&campaign=${campaignId}`} className="underline">Add one</Link> to get per-PC hooks and a party strip in the Run screen.
          </p>
        )}
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {pcs.map((p) => (
            <li key={p.id} className="flex flex-col gap-0.5 rounded-md bg-surface-2 p-2 text-sm">
              <Link href={href(p.id)} className="font-medium text-pc hover:underline">{p.name}</Link>
              <span className="text-xs text-muted">
                {[p.summary, p.fields.player && `played by ${p.fields.player}`, !pcNotes && p.status === "absent" && "absent last time"].filter(Boolean).join(" · ")}
              </span>
              {(pcNotes?.[p.id] ?? []).length > 0 && (
                <span className="flex flex-wrap gap-1">
                  {(pcNotes?.[p.id] ?? []).map((n) => (
                    <span key={n} className={`rounded-full border px-2 text-xs ${n.startsWith("needs") ? "border-accent text-accent" : "border-border text-warn"}`}>
                      {n}
                    </span>
                  ))}
                </span>
              )}
              {p.fields.hook ? <span className="text-dm-only">Hook: {p.fields.hook}</span> : <span className="text-xs text-muted">No hook yet</span>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
