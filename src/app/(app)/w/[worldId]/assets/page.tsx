import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { assetUsage, listAssets, listLibrary } from "@/features/assets/data";
import { LiveAssetLibrary } from "@/features/assets/live-library";
import { entityIndex } from "@/features/lore/data";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { AssetTabs } from "@/features/models3d/asset-tabs";
import { waitingModelCount } from "@/features/models3d/data";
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

/** ?add=1 opens Add; ?add=map comes from Maps' Import (new files default to battle maps); ?tag= filters. */
async function Assets({ params, searchParams }: Props) {
  const { worldId } = await params;
  const sp = await searchParams;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const [assets, usage, index, library, waiting] = await Promise.all([listAssets(worldId), assetUsage(), entityIndex(worldId), listLibrary(worldId), waitingModelCount(worldId).catch(() => 0)]);
  return (
    <>
      <AssetTabs worldId={worldId} active="library" waiting={waiting} />
      <LiveAssetLibrary worldId={worldId} initial={assets} usage={usage} index={index} mapBase={`/w/${worldId}/maps`} handoutsHref={`/w/${worldId}/handouts`}
        library={library}
        addOpen={!!sp.add}
        preset={sp.add === "map" ? "map" : undefined}
        initialTag={typeof sp.tag === "string" ? sp.tag : undefined}
      />
    </>
  );
}
