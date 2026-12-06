import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { entityIndex } from "@/features/lore/data";
import { makeResolver } from "@/features/lore/resolver";
import { sessionAppearances, sessionCombats } from "@/features/memory/data";
import { SessionLog, SessionTabs } from "@/features/memory/views";
import { getSession, sessionEvents } from "@/features/sessions/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Session log") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/s/[sessionId]/log">;

export default function LogPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading the log…" />}>
      <Log {...props} />
    </Suspense>
  );
}

async function Log({ params, searchParams }: Props) {
  const [{ worldId, campaignId, sessionId }, sp] = await Promise.all([params, searchParams]);
  const [session, events, combats, apps, index] = await Promise.all([
    getSession(sessionId),
    sessionEvents(sessionId),
    sessionCombats(sessionId),
    sessionAppearances([sessionId]),
    entityIndex(worldId),
  ]);
  if (!session || session.campaign_id !== campaignId) notFound();
  const byId = new Map(index.map((e) => [e.id, e]));
  const base = `/w/${worldId}/c/${campaignId}`;
  const kind = typeof sp.kind === "string" ? sp.kind : undefined;
  return (
    <>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Log · Session {session.number}{session.title && `: ${session.title}`}</h1>
          <p className="text-sm text-muted">{[session.play_date, session.in_world_date].filter(Boolean).join(" · ") || session.status}</p>
        </div>
        <SessionTabs base={base} sessionId={session.id} current="log" />
        <SessionLog
          events={events}
          combats={combats}
          appearances={apps.flatMap((a) => (byId.get(a.entity_id) ? [{ ...a, name: byId.get(a.entity_id)!.name, type: byId.get(a.entity_id)!.type }] : []))}
          resolve={makeResolver(worldId, index)}
          worldId={worldId}
          filter={kind}
          baseHref={`${base}/s/${session.id}/log`}
        />
      </main>
    </>
  );
}
