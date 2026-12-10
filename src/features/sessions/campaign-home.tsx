import Link from "next/link";
import type { ReactNode } from "react";
import { plainText } from "@/lib/markdown";
import { button } from "@/components/ui/styles";
import { EntityTile } from "@/features/lore/type-tone";
import { NextStep, type PrepProgress } from "@/features/home/next-step";
import type { ArcNext, PcFocus, WorldMove } from "@/features/home/plan";
import { GROUP_LABELS, navItems, sessionTargets, subNav, type AreaGroup, type AreaKey } from "@/features/shell/nav";
import type { ThreadView } from "./prep";

export type HomeSession = { id: string; number: number; title: string; status: string; play_date: string | null; recap?: string | null };

// Each session state has its own color (design audit pick 4), so the list scans by state.
const badge: Record<string, string> = {
  planned: "bg-[var(--type-place-soft)] text-[var(--type-place)]",
  prepped: "bg-accent-soft text-accent",
  live: "bg-lifeline text-lifeline-text",
  played: "bg-[var(--type-story-soft)] text-[var(--type-story)]",
};

/** "Wed, Dec 9" from YYYY-MM-DD; the year is added when it differs from the newest session's (no clock read, so the page can prerender). */
function shortDate(d: string, newestYear?: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const dt = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)));
  const sameYear = !newestYear || d.slice(0, 4) === newestYear;
  return dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: sameYear ? undefined : "numeric", timeZone: "UTC" });
}

/** First sentence-ish of a recap for the session list. */
function gist(recap?: string | null, max = 140) {
  const line = plainText(recap ?? "").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  return line.length > max ? `${line.slice(0, max - 3)}…` : line;
}

/** One line on what each area is for, in the Everything list. */
const ABOUT: Record<AreaKey, string> = {
  home: "This page and the world overview",
  prep: "Get the next session ready, step by step",
  run: "Run the table: scenes, initiative, quick tools",
  remember: "After the session: recaps, the story so far and a catch-up",
  story: "Arcs, threads, secrets and clues, PC arcs, and the world turn",
  lore: "Find anything: people, places, factions, gods, and your books",
  workshop: "Make things: worldbuilding, homebrew, calendar, tables",
  maps: "World and battle maps",
  assets: "Images, music, handouts and the PDF importer",
  inbox: "Every quick idea, waiting to be sorted",
  players: "Live table, sharing and approvals",
  settings: "AI, game system, import, export and trash",
};

const panel = "flex flex-col gap-3 rounded-xl border border-border bg-surface p-5";
const more = "text-sm font-medium text-accent hover:underline";

function Card({ title, label, href, linkText, children }: { title: string; label?: string; href: string; linkText: string; children: ReactNode }) {
  return (
    <section aria-label={label ?? title} className={panel}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold">{title}</h3>
        <Link href={href} className={`${more} shrink-0`}>
          {linkText}
        </Link>
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted">{children}</p>;

function Meter({ filled, segments, label }: { filled: number; segments: number; label: string }) {
  if (!segments) return null;
  // Heat: gold while far off, ember past a third, oxblood past two thirds.
  const heat = filled / segments < 0.34 ? "heat-1" : filled / segments < 0.67 ? "heat-2" : "heat-3";
  return (
    <span className="flex shrink-0 gap-0.5" role="img" aria-label={`${label}: ${filled} of ${segments}`}>
      {Array.from({ length: Math.min(segments, 12) }, (_, i) => (
        <span key={i} className={`h-2.5 w-3.5 rounded-sm ${i < filled ? heat : "bg-surface-2 ring-1 ring-border ring-inset"}`} />
      ))}
    </span>
  );
}

/**
 * Campaign home (wayfinding choice 13, option A): one clear next step from the play dates, then
 * what prep needs (last time, the story, the PCs ranked, the world turn), then everything else.
 */
export function CampaignHome({
  worldId,
  worldName,
  campaign,
  sessions,
  prep,
  threads,
  arcs,
  pcs,
  world,
  worldTurnReady,
  waiting,
  cover,
  renown,
}: {
  worldId: string;
  worldName: string;
  campaign: { id: string; name: string; summary?: string | null };
  sessions: HomeSession[];
  /** Prep progress of the next unplayed session. */
  prep: PrepProgress | null;
  threads: ThreadView[];
  arcs: ArcNext[];
  pcs: PcFocus[];
  world: WorldMove[];
  /** The next session's world turn step is ticked off. */
  worldTurnReady: boolean;
  waiting: number;
  cover?: { src: string; mapId: string; name: string } | null;
  /** Renown changes after the last session, with Undo and Change. */
  renown?: ReactNode;
}) {
  const base = `/w/${worldId}/c/${campaign.id}`;
  const next = [...sessions].reverse().find((s) => s.status !== "played");
  const last = sessions.find((s) => s.status === "played");
  const open = threads
    .filter((t) => !["resolved", "dropped"].includes(t.status))
    .sort((a, b) => Number(b.status === "hot") - Number(a.status === "hot") || Number(b.stale) - Number(a.stale) || (b.lastSession ?? 0) - (a.lastSession ?? 0))
    .slice(0, 3);
  const newestYear = sessions.map((s) => s.play_date?.slice(0, 4)).filter(Boolean).sort().at(-1);
  const targets = sessionTargets(sessions);
  const items = navItems(worldId, campaign.id, targets).filter((i) => i.key !== "home");
  const groups = (Object.keys(GROUP_LABELS) as AreaGroup[]).map((g) => ({ g, items: items.filter((i) => i.group === g) }));

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 lg:max-w-6xl lg:gap-6 lg:px-8 lg:py-8">
      <header
        className={`flex flex-wrap items-end justify-between gap-3 ${cover ? "cover-banner relative isolate overflow-hidden rounded-xl px-5 pt-28 pb-5 sm:px-6 sm:pt-32" : ""}`}
      >
        {cover && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL, sized by the banner */}
            <img src={cover.src} alt="" width={1600} height={900} className="absolute inset-0 -z-20 size-full object-cover object-[center_40%]" />
            <span aria-hidden="true" className="cover-scrim absolute inset-0 -z-10" />
          </>
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <Link href={`/w/${worldId}`} className="eyebrow self-start hover:text-text">
            {worldName}
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight">{campaign.name}</h1>
          {campaign.summary && <p className="story max-w-prose text-muted">{campaign.summary}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {cover && (
            <Link href={`/w/${worldId}/maps/${cover.mapId}`} className="rounded-md px-2 py-1 text-xs text-muted hover:text-text hover:underline" title="The picture is your world's main map">
              {cover.name}
            </Link>
          )}
          {waiting > 0 && (
            <Link href={`${base}/approvals`} className={button}>
              Approvals {waiting}
            </Link>
          )}
        </div>
      </header>

      <NextStep
        base={base}
        campaignId={campaign.id}
        sessions={sessions.map(({ id, number, title, status, play_date }) => ({ id, number, title, status, play_date }))}
        prep={prep}
      />

      {sessions.length === 0 && (
        <Link href={`${base}/setup`} className="flex flex-col gap-1 rounded-xl border border-border bg-surface p-4 hover:bg-surface-2">
          <span className="eyebrow">New campaign</span>
          <span className="text-lg font-semibold">Set it up in a few short steps</span>
          <span className="text-sm text-muted">Pitch, truths, a starting place, three adventure sites, threats and a session zero. Skip any step.</span>
        </Link>
      )}

      {sessions.length > 0 && (
        <section aria-labelledby="ready-h" className="flex flex-col gap-3">
          <h2 id="ready-h" className="eyebrow">
            {next ? `Get ready for session ${next.number}` : "Where things stand"}
          </h2>
          <div className="stagger grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2 lg:gap-5">
            <Card title="Last time" href={last ? `${base}/s/${last.id}/recap` : `${base}/chronicle`} linkText={last ? "Recap" : "Story so far"}>
              {last ? (
                <div className="flex flex-col gap-1">
                  <p className="font-medium">
                    Session {last.number}
                    {last.title && ` · ${last.title}`}
                  </p>
                  {gist(last.recap, 280) ? <p className="story line-clamp-4 text-[0.95rem] text-muted">{gist(last.recap, 280)}</p> : <Empty>No recap yet. Write one from the debrief.</Empty>}
                  <p className="flex flex-wrap gap-x-4 pt-1">
                    <Link href={`${base}/s/${last.id}/log`} className={more}>
                      Session log
                    </Link>
                    <Link href={`${base}/chronicle`} className={more}>
                      Story so far
                    </Link>
                  </p>
                </div>
              ) : (
                <Empty>Nothing played yet.</Empty>
              )}
            </Card>

            <Card title="What's next in the story" label="Story arcs" href={`${base}/story/arcs`} linkText="Story arcs">
              {arcs.length === 0 && <Empty>No active arcs. Add one in Story arcs.</Empty>}
              <ul className="flex flex-col divide-y divide-border">
                {arcs.map((a) => (
                  <li key={a.id} className="flex flex-col gap-0.5 py-2 first:pt-0">
                    <span className="flex items-center justify-between gap-2">
                      <Link href={`/w/${worldId}/lore/${a.id}`} className="font-medium hover:underline">
                        {a.name}
                      </Link>
                      {a.total > 0 && (
                        <span className="font-mono text-xs text-muted tabular-nums">
                          {a.done}/{a.total} beats
                        </span>
                      )}
                    </span>
                    <span className="text-sm">
                      <span className="text-muted">Now:</span> {a.now ?? "not started"}
                      {a.next && (
                        <>
                          {" "}
                          <span className="text-muted">· Next:</span> {a.next}
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {open.length > 0 && (
                <div className="flex flex-col gap-1 border-t border-border pt-2">
                  <h4 className="text-xs font-semibold text-muted">Open threads</h4>
                  <ul className="flex flex-col">
                    {open.map((t) => (
                      <li key={t.id}>
                        <Link href={`/w/${worldId}/lore/${t.id}`} className={`flex items-center gap-2 rounded-md py-1 text-sm hover:underline ${t.status === "hot" ? "row-hot -mx-1.5 px-1.5" : ""}`}>
                          <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${t.status === "hot" ? "bg-bad" : t.stale ? "bg-warn" : "bg-border"}`} />
                          <span className="min-w-0 flex-1 truncate">{t.name}</span>
                          {t.status === "hot" && <span className="text-xs font-bold text-bad">hot</span>}
                          {t.stale && <span className="text-xs text-warn">quiet</span>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>

            <Card title="Character arcs" label="Character arcs" href={`${base}/story/characters`} linkText="Open Character arcs">
              <p className="-mt-2 text-xs text-muted">Most in need of attention first.</p>
              {pcs.length === 0 && (
                <Empty>
                  No player characters yet.{" "}
                  <Link href={`/w/${worldId}/lore/new?type=pc&campaign=${campaign.id}`} className="text-accent hover:underline">
                    Add the party
                  </Link>
                </Empty>
              )}
              <ol className="flex flex-col divide-y divide-border">
                {pcs.map((pc) => (
                  <li key={pc.id}>
                    <Link href={`/w/${worldId}/lore/${pc.id}`} className="flex items-start gap-3 py-2 hover:bg-surface-2">
                      <EntityTile type="pc" name={pc.name} size="sm" />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-semibold">{pc.name}</span>
                          {pc.reasons.map((r) => (
                            <span key={r} className="rounded-full bg-warn/15 px-2 py-0.5 text-xs text-text">
                              {r}
                            </span>
                          ))}
                        </span>
                        {pc.goal && <span className="text-sm"><span className="text-muted">Goal:</span> {pc.goal}</span>}
                        {pc.hook && <span className="text-sm"><span className="text-muted">Next hook:</span> {pc.hook}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </Card>

            <Card title="World turn" label="World turn" href={`${base}/world#turn`} linkText={worldTurnReady ? "Living world" : "Run the world turn"}>
              <p className="-mt-2 text-xs text-muted">
                {worldTurnReady ? "Done for this session." : "Not run yet for this session. Closest to their goal first."}
              </p>
              {world.length === 0 && <Empty>No factions or fronts yet. Add them on the World turn page.</Empty>}
              <ul className="flex flex-col divide-y divide-border">
                {world.map((m) => (
                  <li key={m.id}>
                    <Link href={`/w/${worldId}/lore/${m.id}`} className="flex items-center gap-3 py-2 hover:bg-surface-2">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="font-medium">
                          {m.name} <span className="text-xs font-normal text-muted">{m.kind}</span>
                        </span>
                        <span className="truncate text-sm text-muted">{m.detail}</span>
                      </span>
                      <Meter filled={m.filled} segments={m.segments} label={m.name} />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </section>
      )}

      {renown}

      <section aria-labelledby="all-h" className="flex flex-col gap-3">
        <h2 id="all-h" className="eyebrow">
          Everything
        </h2>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-3 lg:gap-5">
          {groups.map(({ g, items: list }) => (
            <section key={g} aria-label={GROUP_LABELS[g]} className={panel}>
              <h3 className="font-semibold">{GROUP_LABELS[g]}</h3>
              <ul className="flex flex-col gap-3">
                {list.map((i) => {
                  const subs = subNav(i.key, worldId, campaign.id, targets).filter((s) => s.href !== i.href);
                  return (
                    <li key={i.key} className="flex flex-col gap-0.5">
                      <Link href={i.href ?? `/w/${worldId}`} className="font-medium text-accent hover:underline">
                        {i.label}
                      </Link>
                      <span className="text-sm text-muted">{ABOUT[i.key]}</span>
                      {subs.length > 0 && (
                        <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                          {subs.slice(0, 6).map((s) => (
                            <Link key={s.href} href={s.href} className="text-muted hover:text-text hover:underline">
                              {s.label}
                            </Link>
                          ))}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </section>

      {sessions.length > 0 && (
        <section aria-label="Sessions" className={panel}>
          <h2 className="font-semibold">Sessions</h2>
          <ul className="flex flex-col divide-y divide-border">
            {sessions.map((s) => (
              <li key={s.id}>
                <Link href={`${base}/s/${s.id}`} className="flex items-center gap-3 py-2.5 hover:bg-surface-2">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 font-mono text-sm tabular-nums">{s.number}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">{s.title || <span className="text-muted">Untitled</span>}</span>
                    {gist(s.recap) && <span className="truncate text-sm text-muted">{gist(s.recap)}</span>}
                  </span>
                  {s.play_date && <span className="hidden shrink-0 text-sm text-muted sm:inline">{shortDate(s.play_date, newestYear)}</span>}
                  <span className={`rounded-full px-2 py-0.5 text-xs ${badge[s.status] ?? badge.planned}`}>{s.status}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
