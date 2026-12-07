import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { CombatState } from "@/features/combat/combat";
import { AskBox } from "@/features/ai/ask-box";
import { featureReady } from "@/features/ai/client";
import { npcsForRoleplay, runBlocks } from "@/features/cockpit/data";
import { readRunPlan, readTaps } from "@/features/cockpit/run-blocks";
import { LiveCockpit } from "@/features/cockpit/live-cockpit";
import { buildRoleplay } from "@/features/cockpit/roleplay";
import { campaignEncounters, monstersFor } from "@/features/encounters/data";
import { campaignScenes } from "@/features/scenes/data";
import { entityIndex, listEntities } from "@/features/lore/data";
import { activeCombat, campaignStory, getSession, sessionEvents } from "@/features/sessions/data";
import { carryForwardSecrets, readPrep, seedPrep } from "@/features/sessions/prep";
import { campaignPlaces } from "@/features/places/data";
import { campaignClock, livingStory } from "@/features/story/data";
import { CampaignClock } from "@/features/story/campaign-clock";
import { campaignDate, describeDate } from "@/features/story/campaign-date";
import { TableStory } from "@/features/story/table-story";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Cockpit") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/s/[sessionId]/run">;

export default function RunSessionPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Opening the cockpit…" />}>
      <RunSession {...props} />
    </Suspense>
  );
}

/** House rules flagged for the cockpit, random tables and mood sounds (M6 content). */
function cockpitExtras(rows: { id: string; name: string; type: string; summary: string; status: string; tags: string[]; fields: unknown; campaign_id: string | null }[]) {
  const str = (v: unknown) => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter((e): e is [string, string] => typeof e[1] === "string"));
  const all = rows.map((r) => ({ ...r, fields: str(r.fields) }));
  return {
    houseRules: all.filter((r) => r.type === "house_rule"),
    tables: all.filter((r) => r.type === "treasure_table"),
    sounds: all.filter((r) => r.type === "mood"),
    randomTables: all
      .filter((r) => r.type === "random_table")
      .map((r) => ({ id: r.id, name: r.name, rows: r.fields.rows ?? "", die: r.fields.die || undefined, where: r.fields.where || undefined })),
  };
}

/** Party level for encounter suggestions: the trailing number in PC summaries ("Tiefling warlock 3"). */
function partyLevel(pcs: { summary: string }[]) {
  const levels = pcs.map((p) => Number(p.summary.match(/(\d{1,2})\s*$/)?.[1])).filter((n) => n >= 1 && n <= 20);
  return levels.length ? Math.round(levels.reduce((a, b) => a + b, 0) / levels.length) : 3;
}

async function RunSession({ params }: Props) {
  const { worldId, campaignId, sessionId } = await params;
  const [{ session, blocks }, story, index, events, combat, world, living, prepared, npcs, clock, places, scenes, ask, table] = await Promise.all([
    // Tonight's blocks load as soon as the session row arrives (no waterfall).
    getSession(sessionId).then(async (row) => {
      const p = readRunPlan(row?.prep);
      return { session: row, blocks: row ? await runBlocks(worldId, [...p.order, ...p.spares]) : [] };
    }),
    campaignStory(campaignId),
    entityIndex(worldId),
    sessionEvents(sessionId),
    activeCombat(sessionId),
    listEntities(worldId, { types: ["house_rule", "treasure_table", "mood", "random_table"] }),
    livingStory(worldId, campaignId),
    // Monsters load as soon as the encounters arrive, not after every other query (no waterfall).
    campaignEncounters(campaignId).then(async (all) => {
      const list = all.filter((e) => e.groups.length && e.status !== "skipped" && e.status !== "used");
      return { list, monsters: await monstersFor(list.flatMap((e) => e.groups)) };
    }),
    npcsForRoleplay(worldId),
    campaignClock(worldId, campaignId),
    campaignPlaces(worldId),
    campaignScenes(campaignId),
    featureReady("ask"),
    featureReady("brainstorm"),
  ]);
  const { list: preparedList, monsters } = prepared;
  if (!session || session.campaign_id !== campaignId) notFound();
  // Run around blocks (Stage 4): tonight's blocks and spares from Prep's plan.
  const plan = readRunPlan(session.prep);
  const rawReskins = (session.prep && typeof session.prep === "object" ? (session.prep as Record<string, unknown>).reskins : null) ?? {};
  const reskins = Object.fromEntries(
    Object.entries(rawReskins as Record<string, unknown>).filter((e): e is [string, { name: string; read_aloud: string; npc_lines: string }] => {
      const v = e[1] as Record<string, unknown> | null;
      return !!v && typeof v.name === "string" && typeof v.read_aloud === "string" && typeof v.npc_lines === "string";
    }),
  );
  return (
    <>
      <LiveCockpit
        worldId={worldId}
        campaignId={campaignId}
        session={{ id: session.id, number: session.number, title: session.title, status: session.status, started_at: session.started_at, in_world_date: session.in_world_date }}
        prep={seedPrep(readPrep(session.prep), carryForwardSecrets(story), story.filter((r) => r.type === "pc"))}
        index={index}
        story={story}
        events={events}
        combat={combat ? { id: combat.id, state: combat.state as unknown as CombatState } : null}
        partyLevel={partyLevel(story.filter((r) => r.type === "pc"))}
        encounters={{ list: preparedList.map((e) => ({ id: e.id, name: e.name, groups: e.groups })), monsters }}
        extras={{ ...cockpitExtras(world), roleplay: buildRoleplay(npcs, story) }}
        scenes={scenes}
        run={{ blocks, plan, taps: readTaps(session.prep), reskins, aiReady: table.ready }}
        currentPlaceId={places.find((c) => c.id === campaignId)?.placeId ?? null}
        storyTools={
          <>
            {ask.ready && (
              <details className="rounded-md border border-border bg-surface p-2">
                <summary className="cursor-pointer text-sm font-semibold">Ask your notes</summary>
                <div className="pt-2"><AskBox campaignId={campaignId} ready compact /></div>
              </details>
            )}
            <CampaignClock
              worldId={worldId}
              campaignId={campaignId}
              hasCalendar={!!clock.calendar}
              date={describeDate(clock.calendar, campaignDate(clock.sessions, clock.calendar?.today).text)}
            />
            <TableStory ctx={{ worldId, campaignId }} rows={living.rows} />
          </>
        }
      />
    </>
  );
}
