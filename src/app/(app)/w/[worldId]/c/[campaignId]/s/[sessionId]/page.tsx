import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { BrainstormPanel } from "@/features/ai/brainstorm-panel";
import { featureReady } from "@/features/ai/client";
import { sessionReminders } from "@/features/ai/data";
import { ReminderCards } from "@/features/ai/reminder-cards";
import { entityIndex } from "@/features/lore/data";
import { makeResolver } from "@/features/lore/resolver";
import { setConsequenceStatus } from "@/features/memory/actions";
import { consequencesFor } from "@/features/memory/consequences";
import { ReminderButton } from "@/features/memory/reminder-button";
import { ConsequencesDue, SessionTabs } from "@/features/memory/views";
import { renownAttitudes, renownTracks } from "@/features/renown/data";
import { suggestions } from "@/features/renown/renown";
import { RenownStrip } from "@/features/renown/renown-board";
import { saveSessionMeta, setSessionStatus } from "@/features/sessions/actions";
import { campaignStory, getSession, listSessions, sessionEvents } from "@/features/sessions/data";
import { AttendancePicker } from "@/features/sessions/attendance";
import { NextSession } from "@/features/sessions/next-session";
import { npcCardOptions } from "@/features/sessions/npc-card-data";
import { carryForwardSecrets, partyNotes, prepScore, readPrep, seedPrep, threadStatus } from "@/features/sessions/prep";
import { livingStory, spotlightEvents } from "@/features/story/data";
import { arcLines, factionLines } from "@/features/story/arcs";
import { shelfLines } from "@/features/lore/intake";
import { requireUser } from "@/features/worlds/data";
import { spotlight } from "@/features/story/living";
import { PrepSheet } from "@/features/sessions/prep-sheet";
import { prepBlocks } from "@/features/blocks/data";
import { ClueWarnings } from "@/features/story/clue-warnings";
import { CampaignClock } from "@/features/story/campaign-clock";
import { campaignDate, describeDate } from "@/features/story/campaign-date";
import { campaignClock } from "@/features/story/data";
import { PrintButton } from "@/components/ui/print-button";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Prep") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/s/[sessionId]">;

export default function SessionPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading prep…" />}>
      <SessionPrep {...props} />
    </Suspense>
  );
}

async function SessionPrep({ params }: Props) {
  const { worldId, campaignId, sessionId } = await params;
  const [session, sessions, story, index, renown, clock, ai] = await Promise.all([
    getSession(sessionId),
    listSessions(campaignId),
    campaignStory(campaignId),
    entityIndex(worldId),
    renownTracks(campaignId),
    campaignClock(worldId, campaignId),
    featureReady("brainstorm"),
  ]);
  if (!session || session.campaign_id !== campaignId) notFound();
  const [remindAi, attitudes, prepAi, living, npcs, blocks] = await Promise.all([
    featureReady("reminders"),
    renownAttitudes(renown),
    featureReady("prep"),
    livingStory(worldId, campaignId),
    npcCardOptions(worldId, campaignId, session.number),
    prepBlocks(worldId),
  ]);
  const { supabase } = await requireUser();
  const { data: inbox } = await supabase.from("entities").select("id, name, fields").eq("world_id", worldId).eq("type", "inbox").is("archived_at", null).order("created_at", { ascending: false }).limit(1000);
  // Rank the whole inbox (names and fields only), so old parked ideas and requests still reach the shelf.
  const shelf = (inbox ?? []).map((r) => ({ id: r.id, name: r.name, fields: (r.fields ?? {}) as Record<string, string> }));
  const last = sessions.find((s) => s.number < session.number) ?? null;
  const [lastEvents, lastSession] = last ? await Promise.all([sessionEvents(last.id), getSession(last.id)]) : [[], null];
  const reminders = await sessionReminders(campaignId, session.id, sessions.filter((s) => s.number < session.number).map((s) => s.id));
  const lastNotes = lastEvents.filter((e) => ["note", "moment"].includes(e.kind));
  const secrets = carryForwardSecrets(story);
  const pcs = story.filter((r) => r.type === "pc" && r.status !== "retired" && r.status !== "dead");
  // Only sessions that happened: a planned session between them would read as an empty one.
  const played = sessions
    .filter((s) => s.number < session.number && (s.status === "played" || s.status === "live"))
    .map((s) => s.number);
  const spot = spotlight(pcs, await spotlightEvents(campaignId, pcs.map((p) => p.id)), played);
  const lastAttendance = readPrep(lastSession?.prep).attendance;
  const needsMoment = new Set(spot.filter((r) => r.needsMoment).map((r) => r.pc.id));
  const reference = {
    characters: { title: "From your Character Arcs sheet", href: `/w/${worldId}/c/${campaignId}/story/characters`, lines: arcLines(pcs, needsMoment) },
    blocks: { title: `On your idea shelf (${shelf.length})`, href: `/w/${worldId}/inbox`, lines: shelfLines(shelf) },
    world_turn: { title: "From your Faction tracker", href: `/w/${worldId}/c/${campaignId}/world/trackers#factions-h`, lines: factionLines(living.rows.filter((r) => r.type === "faction")) },
  };
  const notes = partyNotes(pcs, { lastAttendance, needsMoment });
  const prep = seedPrep(readPrep(session.prep), secrets, pcs, lastNotes);
  const resolve = makeResolver(worldId, index);
  const location = index.find((e) => e.id === session.location_id) ?? null;
  const base = `/w/${worldId}/c/${campaignId}`;
  const next = { planned: "prepped", prepped: "live", live: "played", played: null }[session.status];
  const nextLabel = { prepped: "Mark prepped", live: "Start session", played: "End session" } as const;

  return (
    <>
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Prep</p>
            <h1 className="text-3xl font-semibold tracking-tight">
              Session {session.number}
              {session.title && ` · ${session.title}`}
            </h1>
            <p className="text-sm text-muted">
              {session.status[0].toUpperCase() + session.status.slice(1)}
              {session.play_date && ` · ${session.play_date}`}
            </p>
          </div>
          <div className="flex gap-2 print:hidden">
            <PrintButton label="Print prep" />
            {session.status === "live" && (
              <Link href={`${base}/s/${session.id}/run`} className={button}>
                Open cockpit
              </Link>
            )}
            {next && (
              <form action={setSessionStatus}>
                <input type="hidden" name="id" value={session.id} />
                <input type="hidden" name="status" value={next} />
                <button className={next === "live" ? button : buttonQuiet}>{nextLabel[next as keyof typeof nextLabel]}</button>
              </form>
            )}
          </div>
        </div>

        <div className="print:hidden">
          <SessionTabs base={base} sessionId={session.id} current="prep" />
        </div>
        {session.status !== "played" && (
          <div className="print:hidden">
            <ReminderButton
              sessionId={session.id}
              title={`Session ${session.number}${session.title ? `: ${session.title}` : ""}`}
              date={session.play_date}
              prepPath={`${base}/s/${session.id}`}
              quizPath={`${base}/quiz`}
              prep={prepScore(prep)}
            />
          </div>
        )}

        <h2 className="sr-only">Prep sheet</h2>
        <PrepSheet
          sessionId={session.id}
          worldId={worldId}
          initial={prep}
          index={index}
          top={<ClueWarnings ctx={{ worldId, campaignId }} rows={story} />}
          ai={{ campaignId, ...prepAi }}
          reference={reference}
          npcs={npcs}
          blocks={blocks}
          rail={
            <>
              <div className="print:hidden">
                <AttendancePicker
                  sessionId={session.id}
                  pcs={pcs.map((p) => ({ id: p.id, name: p.name, player: p.fields.player || undefined }))}
                  initial={prep.attendance ?? {}}
                />
              </div>
              <div className="print:hidden">
                <RenownStrip
                  worldId={worldId}
                  campaignId={campaignId}
                  tracks={renown}
                  names={Object.fromEntries(index.map((e) => [e.id, e.name]))}
                  attitudes={attitudes}
                  pending={suggestions(renown, story.filter((r) => r.type === "consequence")).length}
                />
              </div>
            </>
          }
        />

        <h2 className="mt-2 text-lg font-semibold print:hidden">For reference</h2>
        <details className="rounded-lg border border-border bg-surface p-4 print:hidden">
          <summary className="cursor-pointer text-sm font-medium">Session details and recap</summary>
          <form action={saveSessionMeta} className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value={session.id} />
            <label className="flex flex-col gap-1 text-sm">
              Title
              <input name="title" defaultValue={session.title} maxLength={200} className={input} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Play date
              <input name="play_date" type="date" defaultValue={session.play_date ?? ""} className={input} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              In-world date
              <input name="in_world_date" defaultValue={session.in_world_date} maxLength={120} placeholder="3rd of Frostfall" className={input} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Party location
              <select name="location_id" defaultValue={session.location_id ?? ""} className={input}>
                <option value="">—</option>
                {index.filter((e) => e.type === "location").map((e) => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">
              Recap (after play)
              <textarea name="recap" defaultValue={session.recap} rows={4} className={`${input} py-2`} />
            </label>
            <button className={`${buttonQuiet} sm:col-span-2 sm:justify-self-start`}>Save details</button>
          </form>
        </details>

        <CampaignClock
          worldId={worldId}
          campaignId={campaignId}
          hasCalendar={!!clock.calendar}
          date={describeDate(clock.calendar, campaignDate(clock.sessions, clock.calendar?.today).text)}
        />

        <NextSession
          worldId={worldId}
          campaignId={campaignId}
          last={last}
          lastNotes={lastNotes}
          location={location}
          inWorldDate={session.in_world_date}
          threads={threadStatus(story, session.number)}
          secrets={secrets}
          pcs={pcs}
          pcNotes={notes}
          resolve={resolve}
        />

        {session.status !== "played" && (
          <ReminderCards campaignId={campaignId} sessionId={session.id} initial={reminders} ready={remindAi.ready} why={remindAi.why} />
        )}

        <ConsequencesDue
          {...consequencesFor(story, { sessionNumber: session.number, locationId: session.location_id })}
          worldId={worldId}
          campaignId={campaignId}
          action={setConsequenceStatus}
        />

        <details className="rounded-lg border border-border bg-surface p-4 print:hidden" open={false}>
          <summary className="cursor-pointer text-lg font-semibold">Brainstorm</summary>
          <p className="mb-3 mt-1 text-sm text-muted">Six options at a time for hooks, NPCs, rooms, twists and more. Save one and it waits in Approvals.</p>
          <BrainstormPanel worldId={worldId} campaignId={campaignId} pcs={pcs.map((p) => p.name)} ready={ai.ready} why={ai.why} />
        </details>
      </main>
    </>
  );
}
