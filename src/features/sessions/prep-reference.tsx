import Link from "next/link";
import type { ReactNode } from "react";
import { Markdown, type Resolver } from "@/lib/markdown";
import { plainMentions } from "@/features/story/arcs";
import type { SecretView, StoryRow, ThreadView } from "./prep";

/**
 * Reference panels for the prep page's "For this step" column (Carter, Dec 7: reference he can see
 * beside the step, not below the page). Small, labeled, and only what a step needs.
 */

export function RefSection({ title, href, linkLabel = "Open", tone, children }: { title: string; href?: string; linkLabel?: string; tone?: "dm"; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className={`text-xs font-semibold ${tone === "dm" ? "text-dm-only" : "text-muted"}`}>{title}</h4>
        {href && (
          <Link href={href} className="text-xs font-medium text-accent underline-offset-2 hover:underline">
            {linkLabel}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export function LastTimeRef({
  last,
  notes,
  location,
  inWorldDate,
  resolve,
  short,
}: {
  last: { number: number; title: string; recap: string } | null;
  notes: { kind: string; text: string }[];
  location: { id: string; name: string } | null;
  inWorldDate: string;
  resolve: Resolver;
  /** Recap only, for steps where last time is a reminder rather than the work. */
  short?: boolean;
}) {
  return (
    <RefSection title={last ? `Last time · Session ${last.number}${last.title ? `: ${last.title}` : ""}` : "Last time"}>
      {!last && <p className="text-sm text-muted">This is the first session.</p>}
      {last && (last.recap ? <Markdown text={last.recap} resolve={resolve} className="story text-sm" /> : <p className="text-sm text-muted">No recap written.</p>)}
      {!short && notes.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {notes.slice(-8).map((n, i) => (
            <li key={i} className="flex gap-2">
              <span className="w-3 shrink-0 text-muted">{n.kind === "moment" ? "★" : "·"}</span>
              <Markdown text={n.text} resolve={resolve} className="min-w-0 flex-1" />
            </li>
          ))}
        </ul>
      )}
      {!short && (
        <p className="text-sm">
          <span className="text-muted">Party is at </span>
          {location ? <span className="font-medium">{location.name}</span> : <span className="text-muted">(not set)</span>}
          {inWorldDate && <span className="text-muted"> · {inWorldDate}</span>}
        </p>
      )}
    </RefSection>
  );
}

export function ThreadsRef({ threads, href, hotOnly }: { threads: ThreadView[]; href: string; hotOnly?: boolean }) {
  const live = threads.filter((t) => !["resolved", "dropped"].includes(t.status));
  const list = (hotOnly ? live.filter((t) => t.status === "hot" || t.stale) : live).slice(0, 8);
  return (
    <RefSection title="Open threads" href={href} linkLabel="All threads">
      {list.length === 0 ? (
        <p className="text-sm text-muted">No open threads.</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {list.map((t) => (
            <li key={t.id} className="flex items-baseline gap-2">
              <span className={`shrink-0 rounded px-1.5 text-[11px] font-medium ${t.status === "hot" ? "bg-lifeline text-lifeline-text" : t.stale ? "border border-warn bg-surface text-text" : "bg-surface text-muted"}`}>
                {t.status === "hot" ? "hot" : t.stale ? "stale" : t.status}
              </span>
              <span>{t.name}</span>
            </li>
          ))}
        </ul>
      )}
    </RefSection>
  );
}

export function SecretsRef({ secrets, worldId }: { secrets: SecretView[]; worldId: string }) {
  return (
    <RefSection title={`Unrevealed secrets (${secrets.length})`} tone="dm">
      {secrets.length === 0 ? (
        <p className="text-sm text-muted">No secrets waiting.</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {secrets.map((s) => (
            <li key={s.id} className="flex items-baseline gap-2">
              <span className="shrink-0 font-mono text-xs text-dm-only" title="Importance">
                {"●".repeat(s.importance)}
              </span>
              <Link href={`/w/${worldId}/lore/${s.id}`} className="hover:underline">
                {s.name}
              </Link>
              {s.clues.total > 0 && <span className="text-xs text-muted">clues {s.clues.found}/{s.clues.total}</span>}
            </li>
          ))}
        </ul>
      )}
    </RefSection>
  );
}

/** PC fields shown as labeled rows, in this order; empty ones are left out. */
const PC_ROWS: [string, string][] = [
  ["goals", "Goal"],
  ["arc_question", "Arc question"],
  ["obstacle", "In their way"],
  ["struggle", "Inside them"],
  ["hook", "Hook"],
  ["enjoys", "Enjoys"],
];

/** The party, one small card per PC: goal, arc and hook as labeled rows (Carter, Dec 7: no wall of text). */
export function PartyRef({ pcs, notes, worldId, href }: { pcs: StoryRow[]; notes?: Record<string, string[]>; worldId: string; href: string }) {
  return (
    <RefSection title="The party" href={href} linkLabel="Character arcs">
      {pcs.length === 0 && <p className="text-sm text-muted">No PCs yet.</p>}
      <ul className="flex flex-col gap-2">
        {pcs.map((p) => (
          <li key={p.id} className="flex flex-col gap-1 rounded-lg bg-surface px-3 py-2 text-sm">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <Link href={`/w/${worldId}/lore/${p.id}`} className="font-semibold text-pc hover:underline">
                {p.name}
              </Link>
              {p.fields.player && <span className="text-xs text-muted">{p.fields.player}</span>}
            </div>
            {(notes?.[p.id] ?? []).length > 0 && (
              <span className="flex flex-wrap gap-1">
                {(notes?.[p.id] ?? []).map((n) => (
                  <span key={n} className={`rounded-full border px-2 text-xs ${n.startsWith("needs") ? "border-accent text-accent" : "border-warn text-text"}`}>
                    {n}
                  </span>
                ))}
              </span>
            )}
            <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-2 gap-y-0.5">
              {PC_ROWS.filter(([k]) => p.fields[k]?.trim()).map(([k, label]) => (
                <div key={k} className="contents">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="min-w-0">{plainMentions(p.fields[k])}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </RefSection>
  );
}
