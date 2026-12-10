import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { featureReady } from "@/features/ai/client";
import { assembleAfter } from "@/features/after/assemble";
import { publishedSecrets } from "@/features/after/data";
import { LiveAfter } from "@/features/after/live";
import { debriefData } from "@/features/memory/data";
import { SessionTabs } from "@/features/memory/views";
import { pageTitle } from "@/lib/site";
import { renownTracks } from "@/features/renown/data";
import { readAutoRenown } from "@/features/renown/renown";
import { RenownAuto } from "@/features/renown/renown-auto";
import { requireUser } from "@/features/worlds/data";
import { PageSkeleton } from "@/components/ui/page-skeleton";

// The AI recap can read a long transcript.
export const maxDuration = 300;

export const metadata: Metadata = { title: pageTitle("After the session") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/s/[sessionId]/after">;

export default function AfterPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Reading tonight's log…" />}>
      <After {...props} />
    </Suspense>
  );
}

async function After({ params }: Props) {
  const { worldId, campaignId, sessionId } = await params;
  const { supabase } = await requireUser();
  const [data, ai, published, tracks, row] = await Promise.all([
    debriefData(worldId, sessionId),
    featureReady("recap"),
    publishedSecrets(campaignId),
    renownTracks(campaignId),
    supabase.from("sessions").select("status, prep").eq("id", sessionId).maybeSingle(),
  ]);
  if (!data || data.session.campaign_id !== campaignId) notFound();
  const { session } = data;
  const base = `/w/${worldId}/c/${campaignId}`;
  const props = assembleAfter({ ...data, published, session: { ...session, recap: session.recap ?? "", in_world_date: session.in_world_date ?? "" } });
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          After the session · Session {session.number}
          {session.title && `: ${session.title}`}
        </h1>
        <p className="text-sm text-muted">Cool down, write the recap, update the world, share it. About 15 minutes.</p>
      </div>
      <SessionTabs base={base} sessionId={session.id} current="after" />
      <LiveAfter sessionId={session.id} worldId={worldId} title={`Session ${session.number}`} pcs={data.pcs} index={data.index} ai={ai} sharedAt={session.recap_shared_at}
        renown={
          tracks.length > 0 ? (
            <RenownAuto
              sessionId={session.id}
              initial={readAutoRenown(((row.data?.prep ?? {}) as Record<string, unknown>).renown_auto)}
              scores={Object.fromEntries(tracks.map((t) => [t.id, Number(t.fields.score) || 0]))}
              runNow={row.data?.status === "played"}
              worldHref={`${base}/world#renown`}
            />
          ) : undefined
        }
        {...props}
      />
    </main>
  );
}
