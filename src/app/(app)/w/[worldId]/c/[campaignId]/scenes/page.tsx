import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { entityIndex } from "@/features/lore/data";
import { campaignScenes } from "@/features/scenes/data";
import { SceneList } from "@/features/scenes/scene-cards";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Scenes") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/scenes">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted">Loading…</p>}>
      <Scenes {...props} />
    </Suspense>
  );
}

async function Scenes({ params }: Props) {
  const { worldId, campaignId } = await params;
  const world = await getWorld(worldId);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!world || !campaign) notFound();
  const [scenes, index] = await Promise.all([campaignScenes(campaignId), entityIndex(worldId)]);
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <div className="flex flex-col gap-1">
        <Link href={`/w/${worldId}/c/${campaignId}`} className="text-sm text-muted hover:underline">
          {campaign.name}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Scenes</h1>
        <p className="text-sm text-muted">Scenes you might run: goal, read-aloud text, NPC lines and possible outcomes. The order is only a suggestion. The cockpit shows them in the agenda.</p>
      </div>
      <SceneList worldId={worldId} campaignId={campaignId} scenes={scenes} index={index} />
    </main>
  );
}
