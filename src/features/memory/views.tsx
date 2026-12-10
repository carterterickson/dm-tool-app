// Read-only M2 views: session log, consequences due, chronicle, digest, appearance history.
// No hooks, so they render on the server and on the /dev previews.
import Link from "next/link";
import type { CombatState } from "@/features/combat/combat";
import { TypeBadge } from "@/features/lore/mention-textarea";
import { Markdown, type Resolver } from "@/lib/markdown";
import type { ConsequenceView } from "./consequences";
import { ROLE_LABEL } from "./debrief";
import type { buildDigest } from "./digest";
import type { AppearanceRole } from "@/lib/supabase/types";
import { EmptyState } from "@/components/ui/empty-state";

const h2 = "eyebrow";
const box = "flex flex-col gap-2 rounded-lg border border-border bg-surface p-4";
const ICON: Record<string, string> = { note: "·", moment: "★", reveal: "◆", improvised: "✦", combat: "⚔", thread: "↻", clue: "?", loot: "◇", roll: "⚄" };
const KIND: Record<string, string> = { note: "Note", moment: "Moment", reveal: "Reveal", improvised: "Improvised", combat: "Combat", thread: "Thread", clue: "Clue", loot: "Loot", roll: "Roll" };

type Ev = { id: string; kind: string; text: string; entity_id: string | null; created_at: string };

/** Session log (T-06.02.02): timeline of notes, rolls, reveals, plus each fight's summary. */
export function SessionLog({
  events,
  combats,
  appearances,
  resolve,
  worldId,
  filter,
  baseHref,
}: {
  events: Ev[];
  combats: { id: string; name: string; state: CombatState; created_at: string }[];
  appearances: { entity_id: string; role: string; note: string; name: string; type: string }[];
  resolve: Resolver;
  worldId: string;
  filter?: string;
  baseHref: string;
}) {
  const kinds = [...new Set(events.map((e) => e.kind))];
  const shown = filter ? events.filter((e) => e.kind === filter) : events;
  const start = events[0] ? new Date(events[0].created_at).getTime() : 0;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <section className={box} aria-label="Timeline">
        <nav aria-label="Filter" className="flex flex-wrap gap-1 text-sm">
          <Link href={baseHref} aria-current={!filter ? "page" : undefined} className={`rounded-md px-2 py-1 ${!filter ? "bg-accent-soft font-medium" : "text-muted hover:bg-surface-2"}`}>All {events.length}</Link>
          {kinds.map((k) => (
            <Link key={k} href={`${baseHref}?kind=${k}`} aria-current={filter === k ? "page" : undefined} className={`rounded-md px-2 py-1 ${filter === k ? "bg-accent-soft font-medium" : "text-muted hover:bg-surface-2"}`}>
              {KIND[k] ?? k} {events.filter((e) => e.kind === k).length}
            </Link>
          ))}
        </nav>
        {shown.length === 0 && <p className="text-sm text-muted">Nothing logged in this session.</p>}
        <ol className="flex flex-col">
          {shown.map((e) => {
            const mins = Math.round((new Date(e.created_at).getTime() - start) / 60000);
            const ent = e.entity_id ? resolve(e.entity_id) : undefined;
            return (
              <li key={e.id} className="flex gap-3 border-l border-border py-1.5 pl-3">
                <span className="w-12 shrink-0 font-mono text-xs text-muted tabular-nums" title={new Date(e.created_at).toLocaleTimeString()}>
                  +{Math.floor(mins / 60)}:{String(mins % 60).padStart(2, "0")}
                </span>
                <span className={`w-4 shrink-0 text-center ${e.kind === "moment" ? "text-warn" : e.kind === "reveal" ? "text-dm-only" : "text-muted"}`} title={KIND[e.kind]}>{ICON[e.kind] ?? "·"}</span>
                <div className="min-w-0 flex-1 text-sm">
                  {ent && !e.text.includes(`(${e.entity_id})`) && <Link href={ent.href} className="mention mr-1">{ent.name}:</Link>}
                  <Markdown text={e.text} resolve={resolve} className="inline" />
                </div>
              </li>
            );
          })}
        </ol>
      </section>
      <div className="flex flex-col gap-4">
        <section className={box} aria-label="Fights">
          <h2 className={h2}>Fights ({combats.length})</h2>
          {combats.length === 0 && <p className="text-sm text-muted">No combat this session.</p>}
          {combats.map((c) => {
            const foes = c.state.combatants?.filter((x) => x.side !== "pc") ?? [];
            const down = foes.filter((x) => x.hp <= 0).length;
            return (
              <div key={c.id} className="flex flex-col gap-1 rounded-md bg-surface-2 p-2 text-sm">
                <span className="font-medium">{c.name} · {c.state.round ?? 0} rounds</span>
                <span className="text-muted">{foes.map((f) => f.name).join(", ") || "No foes"}</span>
                <span className="text-xs text-muted">{down} of {foes.length} foes down</span>
              </div>
            );
          })}
        </section>
        <section className={box} aria-label="Appearances">
          <h2 className={h2}>In this session ({appearances.length})</h2>
          {appearances.length === 0 && <p className="text-sm text-muted">Run the debrief to record who showed up.</p>}
          <ul className="flex flex-col gap-1 text-sm">
            {appearances.map((a) => (
              <li key={`${a.entity_id}-${a.role}`} className="flex items-center gap-2">
                <TypeBadge type={a.type} />
                <Link href={`/w/${worldId}/lore/${a.entity_id}`} className="truncate hover:underline">{a.name}</Link>
                <span className="ml-auto shrink-0 text-xs text-muted">{ROLE_LABEL[a.role as AppearanceRole] ?? a.role}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

/** Consequences due this session (T-03.06.03), shown on the prep page. */
export function ConsequencesDue({
  due,
  watch,
  worldId,
  campaignId,
  action,
}: {
  due: ConsequenceView[];
  watch: ConsequenceView[];
  worldId: string;
  campaignId: string;
  action?: (form: FormData) => Promise<void>;
}) {
  const href = (id: string) => `/w/${worldId}/lore/${id}`;
  return (
    <section className={`${box} ${due.length ? "border-warn" : ""}`} aria-label="Consequences">
      <div className="flex items-center justify-between">
        <h2 className={h2}>Consequences {due.length > 0 && <span className="text-warn">· {due.length} due</span>}</h2>
        <Link href={`/w/${worldId}/lore/new?type=consequence&campaign=${campaignId}`} className="text-xs text-muted hover:underline">Add</Link>
      </div>
      {due.length + watch.length === 0 && <p className="text-sm text-muted">Nothing pending. Log one from the Run screen with “⇢ Consequence” when the party does something that should come back.</p>}
      <ul className="flex flex-col gap-1 text-sm">
        {due.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-2">
            <span className="shrink-0 rounded bg-warn/15 px-1.5 text-xs font-medium text-warn">due</span>
            <Link href={href(c.id)} className="min-w-0 flex-1 hover:underline">{c.name}</Link>
            <span className="text-xs text-muted">{c.why}</span>
            {action && (
              <form action={action} className="flex gap-1">
                <input type="hidden" name="id" value={c.id} />
                <button name="status" value="resolved" className="min-h-9 rounded-md border border-border px-2 text-xs">Landed</button>
              </form>
            )}
          </li>
        ))}
        {watch.map((c) => (
          <li key={c.id} className="flex items-center gap-2">
            <span className="shrink-0 rounded bg-surface-2 px-1.5 text-xs text-muted">watch</span>
            <Link href={href(c.id)} className="min-w-0 flex-1 hover:underline">{c.name}</Link>
            <span className="text-xs text-muted">{c.why}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

type ChronSession = { id: string; number: number; title: string; play_date: string | null; in_world_date: string; recap: string };

/** Campaign chronicle (T-06.03.06): every recap, oldest first, as one story. */
export function Chronicle({ sessions, resolve, base }: { sessions: ChronSession[]; resolve: Resolver; base: string }) {
  const told = [...sessions].filter((s) => s.recap.trim()).sort((a, b) => a.number - b.number);
  if (!told.length) return <EmptyState icon="story" title="No recaps yet" hint="Finish a debrief and the recap lands here." />;
  return (
    <ol className="flex flex-col gap-6">
      {told.map((s) => (
        <li key={s.id} className="flex flex-col gap-2 break-inside-avoid">
          <h2 className="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold">
            <Link href={`${base}/s/${s.id}/recap`} className="hover:underline">Session {s.number}{s.title && `: ${s.title}`}</Link>
            <span className="text-sm font-normal text-muted">{[s.play_date, s.in_world_date].filter(Boolean).join(" · ")}</span>
          </h2>
          <Markdown text={s.recap} resolve={resolve} />
        </li>
      ))}
    </ol>
  );
}

/** "Campaign so far" digest (F-06.08). Prints to one page. */
export function Digest({
  digest,
  threads,
  resolve,
  worldId,
  base,
}: {
  digest: ReturnType<typeof buildDigest>;
  threads: { id: string; name: string; status: string; stale: boolean }[];
  resolve: Resolver;
  worldId: string;
  base: string;
}) {
  const href = (id: string) => `/w/${worldId}/lore/${id}`;
  const live = threads.filter((t) => !["resolved", "dropped"].includes(t.status));
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_16rem] print:block">
      <div className="flex flex-col gap-4">
        {digest.sessions.length === 0 && <EmptyState icon="calendar" title="No sessions played yet" hint="Run a session from Prep, then debrief it." />}
        {digest.sessions.map((s) => (
          <section key={s.id} className={`${box} break-inside-avoid`}>
            <h2 className="flex flex-wrap items-baseline gap-x-2 font-semibold">
              <Link href={`${base}/s/${s.id}/log`} className="hover:underline">Session {s.number}{s.title && `: ${s.title}`}</Link>
              {s.in_world_date && <span className="text-sm font-normal text-muted">{s.in_world_date}</span>}
            </h2>
            {s.top.length > 0 ? (
              <ul className="flex flex-col gap-1 text-sm">
                {s.top.map((e) => (
                  <li key={e.id} className="flex gap-2">
                    <span className="w-4 shrink-0 text-center text-muted">{ICON[e.kind]}</span>
                    <span className="min-w-0 flex-1">
                      {e.entity_id && resolve(e.entity_id) && !e.text.includes(`(${e.entity_id})`) && <span className="mr-1 font-medium">{resolve(e.entity_id)!.name}:</span>}
                      <Markdown text={e.text} resolve={resolve} className="inline" />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              s.recap && <Markdown text={s.recap} resolve={resolve} className="text-sm" />
            )}
            {s.people.length > 0 && (
              <p className="text-xs text-muted">
                {s.people.slice(0, 8).map((p, i) => (
                  <span key={`${p.id}-${p.role}`}>
                    {i > 0 && ", "}
                    <Link href={href(p.id)} className="hover:underline">{p.name}</Link> ({ROLE_LABEL[p.role as AppearanceRole]?.toLowerCase() ?? p.role})
                  </span>
                ))}
              </p>
            )}
          </section>
        ))}
      </div>
      <aside className="flex flex-col gap-4">
        <section className={box}>
          <h2 className={h2}>Now</h2>
          <p className="text-sm">{digest.currentDate || <span className="text-muted">No in-world date set</span>}</p>
        </section>
        <section className={box}>
          <h2 className={h2}>Live threads ({live.length})</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {live.map((t) => (
              <li key={t.id} className="flex gap-2">
                <span className={`shrink-0 rounded px-1.5 text-xs ${t.status === "hot" ? "bg-lifeline text-lifeline-text" : t.stale ? "bg-warn/15 text-warn" : "bg-surface-2 text-muted"}`}>{t.stale && t.status !== "hot" ? "stale" : t.status}</span>
                <Link href={href(t.id)} className="hover:underline">{t.name}</Link>
              </li>
            ))}
          </ul>
        </section>
        <section className={box}>
          <h2 className={h2}>Regulars</h2>
          {digest.regulars.length === 0 && <p className="text-sm text-muted">Run debriefs to see who keeps showing up.</p>}
          <ul className="flex flex-col gap-1 text-sm">
            {digest.regulars.map((r) => (
              <li key={r.id} className="flex items-center gap-2">
                <TypeBadge type={r.type} />
                <Link href={href(r.id)} className="flex-1 truncate hover:underline">{r.name}</Link>
                <span className="text-xs text-muted">{r.sessions}×</span>
              </li>
            ))}
          </ul>
          {digest.changed.length > 0 && (
            <p className="text-sm">
              <span className="text-muted">Changed: </span>
              {digest.changed.map((e) => `${e.name} (${e.status})`).join(", ")}
            </p>
          )}
        </section>
      </aside>
    </div>
  );
}

/** "Appeared in sessions 3, 7, 12" with a line per appearance (T-06.02.03, T-06.02.04). */
export function AppearanceHistory({
  rows,
  base,
}: {
  rows: { role: string; note: string; session: { id: string; number: number; title: string; campaign_id: string } | null }[];
  base: (campaignId: string) => string;
}) {
  const withSession = rows.filter((r) => r.session);
  if (!withSession.length) return null;
  const nums = [...new Set(withSession.map((r) => r.session!.number))].sort((a, b) => a - b);
  const met = withSession.filter((r) => ["met", "fought"].includes(r.role)).map((r) => r.session!.number);
  const first = met.length ? Math.min(...met) : nums[0];
  const last = nums.at(-1)!;
  return (
    <section className="flex flex-col gap-2" aria-labelledby="history">
      <h2 id="history" className="eyebrow">History</h2>
      <p className="text-sm">
        Appeared in {nums.length === 1 ? "session" : "sessions"} {nums.join(", ")}
        <span className="text-muted"> · first {met.length ? "met" : "seen"} in {first} · last seen in {last}</span>
      </p>
      <ul className="flex flex-col gap-1 text-sm">
        {withSession.map((a, i) => (
          <li key={i} className="flex gap-2">
            <Link href={`${base(a.session!.campaign_id)}/s/${a.session!.id}/log`} className="w-20 shrink-0 text-muted hover:underline">Session {a.session!.number}</Link>
            <span className="w-20 shrink-0 text-xs leading-5 text-muted">{ROLE_LABEL[a.role as AppearanceRole] ?? a.role}</span>
            <span className="min-w-0 flex-1">{a.note}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Tabs across one session's pages: prep, debrief, log, recap. */
export function SessionTabs({ base, sessionId, current }: { base: string; sessionId: string; current: "prep" | "after" | "debrief" | "log" | "recap" }) {
  const tabs = [
    ["prep", "Prep", `${base}/s/${sessionId}`],
    ["after", "After", `${base}/s/${sessionId}/after`],
    ["debrief", "Debrief", `${base}/s/${sessionId}/debrief`],
    ["log", "Session log", `${base}/s/${sessionId}/log`],
    ["recap", "Recap", `${base}/s/${sessionId}/recap`],
  ] as const;
  return (
    <nav aria-label="Session pages" className="flex gap-1 overflow-x-auto overflow-y-hidden text-sm shadow-[inset_0_-1px_0_var(--border)] [scrollbar-width:none] sm:flex-wrap sm:overflow-visible">
      {tabs.map(([key, label, href]) => (
        <Link
          key={key}
          href={href}
          aria-current={current === key ? "page" : undefined}
          className={`shrink-0 border-b-2 px-3 py-2 ${current === key ? "border-accent font-semibold" : "border-transparent text-muted hover:text-text"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
