import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { assetUsage, listAssets } from "@/features/assets/data";
import { LiveAssetLibrary } from "@/features/assets/live-library";
import { entityIndex } from "@/features/lore/data";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Assets") };

type Props = PageProps<"/w/[worldId]/assets">;

export default function AssetsPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading assets…" />}>
      <Assets {...props} />
    </Suspense>
  );
}

async function Assets({ params }: Props) {
  const { worldId } = await params;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const [assets, usage, index] = await Promise.all([listAssets(worldId), assetUsage(), entityIndex(worldId)]);
  return (
    <>
      <LiveAssetLibrary worldId={worldId} initial={assets} usage={usage} index={index} mapBase={`/w/${worldId}/maps`} handoutsHref={`/w/${worldId}/handouts`} />
    </>
  );
}
