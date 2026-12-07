import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { button, buttonQuiet } from "@/components/ui/styles";
import { AskBox } from "@/features/ai/ask-box";
import { featureReady } from "@/features/ai/client";
import { entityIndex } from "@/features/lore/data";
import { makeResolver } from "@/features/lore/resolver";
import { setConsequenceStatus } from "@/features/memory/actions";
import { consequencesFor } from "@/features/memory/consequences";
import { playedSessions, trainerData } from "@/features/memory/data";
import { previouslyOn } from "@/features/memory/recap";
import {
  recapSummary,
  rememberTimeline,
  shortDate,
} from "@/features/memory/remember";
import { generateCards, pickQuiz } from "@/features/memory/trainer";
import { campaignStory } from "@/features/sessions/data";
import { getWorld } from "@/features/worlds/data";
import { Markdown } from "@/lib/markdown";
import { pageTitle } from "@/lib/site";
import { EmptyState } from "@/components/ui/empty-state";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Remember") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/remember">;

export default function RememberPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Remember {...props} />
    </Suspense>
  );
}

const box =
  "flex flex-col gap-2 rounded-lg border border-border bg-surface p-4";
const chip = "rounded-full border px-2 py-0.5 text-[11px] font-medium";

function Shared({ at }: { at: string | null }) {
  return at ? (
    <span className={`${chip} border-border text-muted`}>Shared</span>
  ) : (
    <span className={`${chip} border-warn/50 text-warn`}>Not shared</span>
  );
}

async function Remember({ params }: Props) {
  await connection();
  const { worldId, campaignId } = await params;
  const [world, sessions, story, trainer, ask, index] = await Promise.all([
    getWorld(worldId),
    playedSessions(campaignId),
    campaignStory(campaignId),
    trainerData(worldId, campaignId),
    featureReady("ask"),
    entityIndex(worldId),
  ]);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!world || !campaign) notFound();
  const base = `/w/${worldId}/c/${campaignId}`;
  const resolve = makeResolver(worldId, index);
  const names = new Map(trainer.sources.map((s) => [s.id, s.name]));
  const quiz = pickQuiz(
    generateCards(trainer.sources, names),
    trainer.schedules,
    { boost: trainer.boost },
  );
  const { latest, earlier, next } = rememberTimeline(sessions);
  const needDebrief = sessions.filter(
    (s) => (s.status === "played" || s.status === "live") && !s.debriefed_at,
  );
  const nextNumber = next?.number ?? (latest?.number ?? 0) + 1;
  const cons = consequencesFor(story, {
    sessionNumber: nextNumber,
    locationId: next?.location_id ?? latest?.location_id ?? null,
  });
  const readAloud = latest ? previouslyOn(latest.recap, campaign.name) : "";
  const hot = story
    .filter((r) => r.type === "thread" && r.status === "hot")
    .slice(0, 3);
  const where = latest?.location_id ? resolve(latest.location_id) : undefined;
  const recapCount = sessions.filter((s) => s.recap.trim()).length;

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={base} className="eyebrow self-start hover:text-text">
            {campaign.name}
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">After the session</h1>
          <p className="text-sm text-muted">
            What happened, and what comes back next time.
          </p>
        </div>
        <nav
          aria-label="Memory tools"
          className="grid grid-cols-3 gap-2 sm:flex"
        >
          {[
            {
              href: `${base}/quiz`,
              title: "Memory quiz",
              sub: `Flashcards on your names · ${quiz.cards.length} ready`,
            },
            {
              href: `${base}/digest`,
              title: "Digest",
              sub: "Last 3 sessions on one page",
            },
            {
              href: `${base}/chronicle`,
              title: "Chronicle",
              sub: "Every recap as one story",
            },
          ].map((t) => (
            <Link
              key={t.title}
              href={t.href}
              className="flex min-h-11 flex-col justify-center rounded-md border border-border bg-surface px-3 py-1.5 transition hover:border-accent hover:bg-surface-2"
            >
              <span className="text-sm font-semibold">{t.title}</span>
              <span className="text-xs text-muted">{t.sub}</span>
            </Link>
          ))}
        </nav>
      </div>

      {needDebrief.map((s) => (
        <Link
          key={s.id}
          href={`${base}/s/${s.id}/after`}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent bg-accent-soft p-4"
        >
          <span className="flex flex-col gap-0.5">
            <span className="eyebrow">Needs its cooldown</span>
            <span className="text-lg font-semibold">
              Session {s.number}
              {s.title && `: ${s.title}`}
            </span>
            <span className="text-sm text-muted">
              Players&apos; stars and wishes, the recap, world updates, then share it.
            </span>
          </span>
          <span className={button}>Start the cooldown</span>
        </Link>
      ))}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-5">
          {sessions.length === 0 ? (
            <EmptyState
              icon="calendar"
              title="No sessions yet"
              hint="After you run a session and debrief it, its recap shows up here with what to bring back next time."
            />
          ) : (
            <section
              aria-labelledby="focus-h"
              className="flex flex-col overflow-hidden rounded-lg border border-accent/60 bg-surface"
            >
              <div className="flex min-w-0 flex-col gap-2 px-4 pt-3 pb-3">
                {latest ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="eyebrow">
                        Last session · Session {latest.number}
                        {latest.play_date &&
                          ` · ${shortDate(latest.play_date)}`}
                      </span>
                      <Shared at={latest.recap_shared_at} />
                    </div>
                    <h2
                      id="focus-h"
                      className="text-lg font-semibold tracking-tight"
                    >
                      {latest.title || `Session ${latest.number}`}
                    </h2>
                    {latest.recap.trim() ? (
                      <Markdown
                        text={latest.recap}
                        resolve={resolve}
                        className="flex flex-col gap-1.5 text-sm leading-relaxed"
                      />
                    ) : (
                      <p className="text-sm text-muted">
                        No recap yet. Write five sentences while it&apos;s
                        fresh.
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`${base}/s/${latest.id}/recap`}
                        className={
                          latest.recap_shared_at ? buttonQuiet : button
                        }
                      >
                        {latest.recap_shared_at
                          ? "Edit recap"
                          : latest.recap.trim()
                            ? "Edit and share"
                            : "Write recap"}
                      </Link>
                      <Link
                        href={`${base}/s/${latest.id}/log`}
                        className={buttonQuiet}
                      >
                        Session log
                      </Link>
                      {latest.debriefed_at && (
                        <Link
                          href={`${base}/s/${latest.id}/debrief`}
                          className={buttonQuiet}
                        >
                          Debrief
                        </Link>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <span className="eyebrow">Last session</span>
                    <h2
                      id="focus-h"
                      className="text-lg font-semibold tracking-tight"
                    >
                      Nothing played yet
                    </h2>
                    <p className="text-sm text-muted">
                      Once you run a session, its recap lands here.
                    </p>
                  </>
                )}
              </div>

              <div
                className="flex min-w-0 flex-col gap-2 border-t border-border bg-surface-2/60 px-4 pt-3 pb-4"
                aria-label="Next session"
              >
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="eyebrow text-accent">
                    Up next · Session {nextNumber}
                    {next?.play_date && ` · ${shortDate(next.play_date)}`}
                  </span>
                  <h3 className="font-semibold">
                    {next?.title ||
                      (next ? `Session ${next.number}` : "Not planned yet")}
                  </h3>
                </div>
                <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_auto]">
                  {readAloud && (
                    <Step n={1} title="Read aloud to open">
                      <blockquote className="border-l-2 border-accent pl-3 text-sm leading-relaxed italic">
                        {readAloud}
                      </blockquote>
                    </Step>
                  )}
                  <Step n={readAloud ? 2 : 1} title="Expect at the table">
                    {cons.due.length + hot.length === 0 && !where && (
                      <p className="text-muted">
                        Nothing flagged. Add consequences from the cockpit as
                        they happen.
                      </p>
                    )}
                    <ul className="flex flex-col gap-1.5">
                      {cons.due.map((c) => (
                        <li key={c.id} className="flex gap-2">
                          <span
                            className="mt-1.5 size-2 shrink-0 rounded-full bg-warn"
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1">
                            <Link
                              href={`/w/${worldId}/lore/${c.id}`}
                              className="hover:underline"
                            >
                              {c.name}
                            </Link>
                            <span className="text-xs text-muted">
                              {" "}
                              · comes back, {c.why}
                            </span>
                          </span>
                        </li>
                      ))}
                      {hot.map((t) => (
                        <li key={t.id} className="flex gap-2">
                          <span
                            className="mt-1.5 size-2 shrink-0 rounded-full bg-accent"
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1">
                            <Link
                              href={`/w/${worldId}/lore/${t.id}`}
                              className="hover:underline"
                            >
                              {t.name}
                            </Link>
                            <span className="text-xs text-muted">
                              {" "}
                              · hot thread
                            </span>
                          </span>
                        </li>
                      ))}
                      {where && (
                        <li className="flex gap-2">
                          <span
                            className="mt-1.5 size-2 shrink-0 rounded-full bg-muted"
                            aria-hidden
                          />
                          <span>
                            Party is at{" "}
                            <Link href={where.href} className="mention">
                              {where.name}
                            </Link>
                            {latest?.in_world_date && (
                              <span className="text-muted">
                                {" "}
                                · {latest.in_world_date}
                              </span>
                            )}
                          </span>
                        </li>
                      )}
                    </ul>
                  </Step>
                  <Step n={readAloud ? 3 : 2} title="Open the session">
                    {next ? (
                      <div className="flex flex-wrap gap-2">
                        <Link
                          href={`${base}/s/${next.id}/run`}
                          className={button}
                        >
                          Start session {next.number}
                        </Link>
                        <Link
                          href={`${base}/s/${next.id}`}
                          className={buttonQuiet}
                        >
                          Prep
                        </Link>
                      </div>
                    ) : (
                      <Link href={base} className={`${button} self-start`}>
                        Plan session {nextNumber}
                      </Link>
                    )}
                  </Step>
                </ol>
              </div>
            </section>
          )}

          {earlier.length > 0 && (
            <section
              aria-labelledby="earlier-h"
              className="flex flex-col gap-2"
            >
              <div className="flex items-baseline justify-between">
                <h2 id="earlier-h" className="eyebrow">
                  Earlier sessions
                </h2>
                <Link
                  href={`${base}/chronicle`}
                  className="text-xs text-muted hover:underline"
                >
                  Read all {recapCount} as one story
                </Link>
              </div>
              <ol className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                {earlier.map((s) => {
                  const sum = recapSummary(s.recap);
                  return (
                    <li key={s.id} className={`${box} hover:border-accent`}>
                      <span className="eyebrow">
                        Session {s.number}
                        {s.play_date && ` · ${shortDate(s.play_date)}`}
                      </span>
                      <span className="font-semibold">
                        {s.title || (
                          <span className="text-muted">Untitled</span>
                        )}
                      </span>
                      <p
                        className={`line-clamp-3 text-sm ${sum ? "" : "text-muted"}`}
                      >
                        {sum || "No recap written."}
                      </p>
                      <span className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-sm">
                        <Shared at={s.recap_shared_at} />
                        <Link
                          href={`${base}/s/${s.id}/recap`}
                          className="text-accent underline-offset-2 hover:underline"
                        >
                          Open recap
                        </Link>
                        <Link
                          href={`${base}/s/${s.id}/log`}
                          className="text-muted underline-offset-2 hover:underline"
                        >
                          Log
                        </Link>
                        {!s.debriefed_at && s.status === "played" && (
                          <Link
                            href={`${base}/s/${s.id}/debrief`}
                            className="text-muted underline-offset-2 hover:underline"
                          >
                            Debrief
                          </Link>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
        </div>

        <aside
          className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-20 xl:self-start"
          aria-label="Memory tools"
        >
          <section aria-labelledby="ask-h" className={box}>
            <div className="flex items-center justify-between">
              <h2 id="ask-h" className="eyebrow">
                Ask your campaign
              </h2>
              <Link
                href={`${base}/ask`}
                className="text-xs text-muted hover:underline"
              >
                Full page
              </Link>
            </div>
            <AskBox campaignId={campaignId} ready={ask.ready} why={ask.why} />
          </section>
          <section
            aria-labelledby="cons-h"
            className={`${box} ${cons.due.length ? "border-warn/60" : ""}`}
          >
            <div className="flex items-center justify-between">
              <h2 id="cons-h" className="eyebrow">
                Consequences
                {cons.due.length > 0 && (
                  <span className="text-warn"> · {cons.due.length} due</span>
                )}
              </h2>
              <Link
                href={`/w/${worldId}/lore/new?type=consequence&campaign=${campaignId}`}
                className="text-xs text-muted hover:underline"
              >
                Add
              </Link>
            </div>
            {cons.due.length + cons.watch.length === 0 && (
              <p className="text-sm text-muted">
                Nothing pending. Log one from the cockpit with “⇢ Consequence”
                when the party does something that should come back.
              </p>
            )}
            <ul className="flex flex-col divide-y divide-border text-sm">
              {[
                ...cons.due.map((c) => ({ ...c, due: true })),
                ...cons.watch.map((c) => ({ ...c, due: false })),
              ].map((c) => (
                <li
                  key={c.id}
                  className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0"
                >
                  <Link
                    href={`/w/${worldId}/lore/${c.id}`}
                    className="hover:underline"
                  >
                    {c.name}
                  </Link>
                  <span className="flex items-center gap-2 text-xs text-muted">
                    <span
                      className={`rounded px-1.5 font-medium ${c.due ? "bg-warn/15 text-warn" : "bg-surface-2"}`}
                    >
                      {c.due ? "due" : "watch"}
                    </span>
                    <span className="min-w-0 flex-1">{c.why}</span>
                    {c.due && (
                      <form action={setConsequenceStatus}>
                        <input type="hidden" name="id" value={c.id} />
                        <button
                          name="status"
                          value="resolved"
                          className="min-h-8 rounded-md border border-border px-2 text-xs text-text hover:bg-surface-2"
                        >
                          Landed
                        </button>
                      </form>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </main>
  );
}

/** One numbered step of "Up next": same card for each, so they read as one sequence. */
function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-md border border-border bg-surface p-3 text-sm">
      <span className="flex items-center gap-2">
        <span
          className="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-semibold text-bg tabular-nums"
          aria-hidden
        >
          {n}
        </span>
        <span className="eyebrow">
          <span className="sr-only">Step {n}: </span>
          {title}
        </span>
      </span>
      {children}
    </li>
  );
}
