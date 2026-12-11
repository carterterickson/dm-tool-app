import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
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
import { ConsequencesDue } from "@/features/memory/views";
import { saveSessionMeta } from "@/features/sessions/actions";
import { StartSession } from "@/features/cockpit/end-session";
import { PrepMenu } from "@/features/sessions/prep-menu";
import { LastTimeRef, PartyRef, SecretsRef, ThreadsRef } from "@/features/sessions/prep-reference";
import { getSession, listSessions, campaignStory, sessionEvents } from "@/features/sessions/data";
import { npcCardOptions } from "@/features/sessions/npc-card-data";
import { carryForwardSecrets, firstSessionPrep, partyNotes, readPrep, seedPrep, stepScore, threadStatus } from "@/features/sessions/prep";
import { livingStory, spotlightEvents } from "@/features/story/data";
import { factionLines } from "@/features/story/arcs";
import { shelfLines } from "@/features/lore/intake";
import { requireUser } from "@/features/worlds/data";
import { spotlight } from "@/features/story/living";
import { PrepSheet } from "@/features/sessions/prep-sheet";
import type { PlanData } from "@/features/sessions/prep-plan";
import { spotlightPcs, trackedFrom } from "@/features/sessions/plan";
import { prepBlocks } from "@/features/blocks/data";
import { ClueWarnings } from "@/features/story/clue-warnings";
import { CampaignClock } from "@/features/story/campaign-clock";
import { campaignDate, describeDate } from "@/features/story/campaign-date";
import { campaignClock } from "@/features/story/data";
import { pageTitle } from "@/lib/site";
import { ownTitle } from "@/features/sessions/title";

export const metadata: Metadata = { title: pageTitle("Prep") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/s/[sessionId]">;

export default function SessionPage(props: Props) {
  return (
    <SessionPrep {...props} />
  );
}

async function SessionPrep({ params }: Props) {
  const { worldId, campaignId, sessionId } = await params;
  // Everything that needs only the URL loads at once; the rest waits only for what it uses.
  // (Each wait here is a round trip to the database, so fewer rounds = a faster page.)
  const { supabase } = await requireUser();
  const [session, sessions, story, index, clock, ai, remindAi, prepAi, living, blocks, { data: inbox }] = await Promise.all([
    getSession(sessionId),
    listSessions(campaignId),
    campaignStory(campaignId),
    entityIndex(worldId),
    campaignClock(worldId, campaignId),
    featureReady("brainstorm"),
    featureReady("reminders"),
    featureReady("prep"),
    livingStory(worldId, campaignId),
    prepBlocks(worldId),
    supabase.from("entities").select("id, name, fields").eq("world_id", worldId).eq("type", "inbox").is("archived_at", null).order("created_at", { ascending: false }).limit(1000),
  ]);
  if (!session || session.campaign_id !== campaignId) notFound();
  // Rank the whole inbox (names and fields only), so old parked ideas and requests still reach the shelf.
  const shelf = (inbox ?? []).map((r) => ({ id: r.id, name: r.name, fields: (r.fields ?? {}) as Record<string, string> }));
  const last = sessions.find((s) => s.number < session.number) ?? null;
  const pcs = story.filter((r) => r.type === "pc" && r.status !== "retired" && r.status !== "dead");
  const [npcs, lastEvents, lastSession, reminders, pcEvents] = await Promise.all([
    npcCardOptions(worldId, campaignId, session.number),
    last ? sessionEvents(last.id) : [],
    last ? getSession(last.id) : null,
    sessionReminders(campaignId, session.id, sessions.filter((s) => s.number < session.number).map((s) => s.id)),
    spotlightEvents(campaignId, pcs.map((p) => p.id)),
  ]);
  const lastNotes = lastEvents.filter((e) => ["note", "moment"].includes(e.kind));
  const secrets = carryForwardSecrets(story);
  // Only sessions that happened: a planned session between them would read as an empty one.
  const played = sessions
    .filter((s) => s.number < session.number && (s.status === "played" || s.status === "live"))
    .map((s) => s.number);
  const spot = spotlight(pcs, pcEvents, played);
  const lastAttendance = readPrep(lastSession?.prep).attendance;
  const needsMoment = new Set(spot.filter((r) => r.needsMoment).map((r) => r.pc.id));
  const reference = {
    blocks: { title: `On your idea shelf (${shelf.length})`, href: `/w/${worldId}/inbox`, lines: shelfLines(shelf) },
    world_turn: { title: "From your Faction tracker", href: `/w/${worldId}/c/${campaignId}/world/trackers#factions-h`, lines: factionLines(living.rows.filter((r) => r.type === "faction")) },
  };
  const notes = partyNotes(pcs, { lastAttendance, needsMoment });
  const prep = firstSessionPrep(seedPrep(readPrep(session.prep), secrets, pcs, lastNotes), !last);
  const resolve = makeResolver(worldId, index);
  const location = index.find((e) => e.id === session.location_id) ?? null;
  const base = `/w/${worldId}/c/${campaignId}`;

  const threads = threadStatus(story, session.number);
  const threadsHref = `${base}/story`;
  const partyHref = `${base}/story/characters`;
  const lastTime = <LastTimeRef last={last} notes={lastNotes} location={location} inWorldDate={session.in_world_date} resolve={resolve} />;
  const lastShort = <LastTimeRef last={last} notes={lastNotes} location={location} inWorldDate={session.in_world_date} resolve={resolve} short />;
  const party = <PartyRef pcs={pcs} notes={notes} worldId={worldId} href={partyHref} />;
  const secretsRef = <SecretsRef secrets={secrets} worldId={worldId} />;
  const brainstorm = (
    <details className="rounded-lg border border-border bg-surface p-3">
      <summary className="cursor-pointer text-sm font-semibold">Brainstorm</summary>
      <p className="mb-3 mt-1 text-xs text-muted">Six options at a time for hooks, NPCs, rooms, twists and more.</p>
      <BrainstormPanel worldId={worldId} campaignId={campaignId} pcs={pcs.map((p) => p.name)} ready={ai.ready} why={ai.why} />
    </details>
  );
  // "For this step" panels (Carter, Dec 7): only what each step needs, beside it.
  const refs = {
    look_back: (
      <>
        {lastTime}
        <CampaignClock worldId={worldId} campaignId={campaignId} hasCalendar={!!clock.calendar} date={describeDate(clock.calendar, campaignDate(clock.sessions, clock.calendar?.today).text)} />
        <ThreadsRef threads={threads} href={threadsHref} />
        {session.status !== "played" && <ReminderCards campaignId={campaignId} sessionId={session.id} initial={reminders} ready={remindAi.ready} why={remindAi.why} />}
      </>
    ),
    characters: party,
    world_turn: (
      <>
        <ConsequencesDue
          {...consequencesFor(story, { sessionNumber: session.number, locationId: session.location_id })}
          worldId={worldId}
          campaignId={campaignId}
          action={setConsequenceStatus}
        />
        <ThreadsRef threads={threads} href={threadsHref} />
      </>
    ),
    blocks: (
      <>
        <ThreadsRef threads={threads} href={threadsHref} />
        {party}
        {brainstorm}
      </>
    ),
    strong_start: (
      <>
        {lastShort}
        <ThreadsRef threads={threads} href={threadsHref} hotOnly />
        {party}
      </>
    ),
    deepen: (
      <>
        {secretsRef}
        <ClueWarnings ctx={{ worldId, campaignId }} rows={story} />
        {party}
        {brainstorm}
      </>
    ),
    freeze_kit: (
      <>
        {party}
        {secretsRef}
      </>
    ),
    default: (
      <>
        {lastShort}
        {secretsRef}
      </>
    ),
  };
  const detailsForm = (
    <form action={saveSessionMeta} className="grid gap-3 sm:grid-cols-2">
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
        {/* Note #402: "Party location" read as start, end or most of the night. It is the start.
            Note #465: the label says enough, no hint under it. */}
        Where the party starts
        <select name="location_id" defaultValue={session.location_id ?? ""} className={input}>
          <option value="">—</option>
          {index
            .filter((e) => e.type === "location")
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm sm:col-span-2">
        Recap (after play)
        <textarea name="recap" defaultValue={session.recap} rows={4} className={`${input} py-2`} />
      </label>
      <button className={`${buttonQuiet} sm:col-span-2 sm:justify-self-start`}>Save details</button>
    </form>
  );
  const pcList = pcs.map((p) => ({ id: p.id, name: p.name, player: p.fields.player || undefined }));
  // The PCs, World turn and Plan tonight steps (Carter's picks, Dec 7).
  const live = threads.filter((t) => !["resolved", "dropped"].includes(t.status));
  const ofType = (t: string) => living.rows.filter((r) => r.type === t);
  const plan: PlanData = {
    pcs: spotlightPcs(spot),
    tracked: trackedFrom(living.rows),
    attach: [
      ...ofType("faction").map((r) => ({ id: r.id, name: r.name, group: "Factions" })),
      ...ofType("npc").map((r) => ({ id: r.id, name: r.name, group: "NPCs" })),
      ...pcs.map((r) => ({ id: r.id, name: r.name, group: "PCs" })),
      ...index.filter((e) => e.type === "location").map((e) => ({ id: e.id, name: e.name, group: "Places" })),
      ...blocks.map((b) => ({ id: b.id, name: b.name, group: "Blocks" })),
    ].slice(0, 400),
    ctx: {
      threads: [...live.filter((t) => t.status === "hot"), ...live.filter((t) => t.status !== "hot")].map((t) => t.name),
      pcs: pcs.map((p) => ({ id: p.id, name: p.name })),
      situations: [...ofType("situation").map((r) => r.name), ...(prep.sections.find((x) => x.key === "scenes")?.items.map((i) => i.text.replace(/@\[([^\]]+)\]\([^)]+\)/g, "$1")) ?? [])],
    },
    ai: prepAi.ready ? { worldId, campaignId } : null,
    world: { worldId, campaignId, sessionId },
  };
  const when = [session.play_date && new Date(`${session.play_date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }), session.status === "live" ? "playing now" : session.status === "played" ? "played" : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <main className="flex w-full max-w-7xl flex-col gap-5 px-4 sm:px-8 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="eyebrow">Prep{when && ` · ${when}`}</p>
            <h1 className="text-3xl font-semibold tracking-tight">
              Session {session.number}
              {ownTitle(session.number, session.title) && ` · ${ownTitle(session.number, session.title)}`}
            </h1>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <PrepMenu
              details={detailsForm}
              reminder={
                session.status !== "played" ? (
                  <ReminderButton
                    sessionId={session.id}
                    title={`Session ${session.number}${ownTitle(session.number, session.title) ? `: ${ownTitle(session.number, session.title)}` : ""}`}
                    date={session.play_date}
                    prepPath={`${base}/s/${session.id}`}
                    quizPath={`${base}/quiz`}
                    prep={stepScore(prep, Object.fromEntries(blocks.map((b) => [b.id, b.fields])))}
                  />
                ) : undefined
              }
              links={[
                { label: "After the session", href: `${base}/s/${session.id}/after` },
                { label: "Debrief", href: `${base}/s/${session.id}/debrief` },
                { label: "Session log", href: `${base}/s/${session.id}/log` },
                { label: "Recap", href: `${base}/s/${session.id}/recap` },
              ]}
            />
            {session.status === "live" ? (
              <Link href={`${base}/s/${session.id}/run`} className={button}>
                Open Run
              </Link>
            ) : session.status !== "played" ? (
              <StartSession sessionId={session.id} pcs={pcList} attendance={prep.attendance} />
            ) : null}
          </div>
        </div>

        <h2 className="sr-only">Prep sheet</h2>
        <PrepSheet sessionId={session.id} worldId={worldId} initial={prep} index={index} ai={{ campaignId, ...prepAi }} reference={reference} refs={refs} npcs={npcs} blocks={blocks} plan={plan} />
      </main>
    </>
  );
}
