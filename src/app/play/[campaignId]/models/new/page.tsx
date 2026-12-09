import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { typeDef } from "@/features/lore/registry";
import { kindForEntry } from "@/features/models3d/catalog";
import { entryContext } from "@/features/models3d/prefill";
import { RequestFlow } from "@/features/models3d/request-flow";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Ask for a 3D model") };

type Props = PageProps<"/play/[campaignId]/models/new">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <NewModel {...props} />
    </Suspense>
  );
}

async function NewModel({ params, searchParams }: Props) {
  const [{ campaignId }, sp] = await Promise.all([params, searchParams]);
  const entityId = z.uuid().safeParse(sp.entity);
  if (!entityId.success) redirect(`/play/${campaignId}/models`);
  const { campaign, rows } = await loadPlay(campaignId);
  // Only what this player's wiki shows: player_wiki() filters on the server.
  const row = rows.find((r) => r.id === entityId.data);
  if (!row) notFound();
  const medium = sp.medium === "picture" ? "picture" : "model";
  const fields = (row.fields && typeof row.fields === "object" && !Array.isArray(row.fields) ? row.fields : {}) as Record<string, unknown>;
  return (
    <PlayerShell campaign={campaign} tab="models">
      <h1 className="text-2xl font-semibold tracking-tight">{medium === "picture" ? `Ask for a picture of ${row.name}` : "Ask for a 3D model"}</h1>
      <RequestFlow
        mode="player"
        worldId={campaign.worldId}
        campaignId={campaignId}
        worldName={campaign.worldName}
        entry={{ id: row.id, name: row.name, typeLabel: typeDef(row.type).label, pictureUrl: null, context: entryContext({ type: row.type, name: row.name, summary: row.summary, fields }) }}
        initial={{ kind: kindForEntry(row.type, row.name, row.tags ?? []), answers: {} }}
        medium={medium}
        doneHref={`/play/${campaignId}/models/{id}`}
      />
    </PlayerShell>
  );
}
