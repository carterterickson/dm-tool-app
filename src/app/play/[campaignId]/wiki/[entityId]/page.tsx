import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { WikiEntity } from "@/features/players/player-views";
import { pageTitle } from "@/lib/site";
import Link from "next/link";
import { playerModel } from "@/features/models3d/data";
import { MODEL_TYPES } from "@/features/models3d/groups";
import { ModelCard } from "@/features/models3d/model-card";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Wiki") };

type Props = PageProps<"/play/[campaignId]/wiki/[entityId]">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Entry {...props} />
    </Suspense>
  );
}

async function Entry({ params }: Props) {
  const { campaignId, entityId } = await params;
  const { campaign, rows } = await loadPlay(campaignId);
  const row = rows.find((r) => r.id === entityId);
  if (!row) notFound();
  // Only a model for an entry this player may see the look of: player_models() filters on the server.
  const model = MODEL_TYPES.includes(row.type) ? await playerModel(campaignId, entityId).catch(() => null) : null;
  return (
    <PlayerShell campaign={campaign} tab="wiki" dmHref={`/w/${campaign.worldId}/lore/${entityId}?campaign=${campaignId}`}>
      <WikiEntity campaignId={campaignId} row={row} rows={rows} />
      {model && <ModelCard name={row.name} modelUrl={model.modelUrl} renderUrl={model.renderUrl} />}
      {MODEL_TYPES.includes(row.type) && (
        <Link href={`/play/${campaignId}/models/new?entity=${entityId}`} className="self-start text-sm font-medium text-accent hover:underline">
          {model ? "Ask for a new 3D model" : "Ask for a 3D model"}
        </Link>
      )}
    </PlayerShell>
  );
}
