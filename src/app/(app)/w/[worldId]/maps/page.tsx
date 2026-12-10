import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { listMaps } from "@/features/assets/data";
import { MapGallery } from "@/features/maps/map-gallery";
import { NewMapButton } from "@/features/maps/new-map";
import { getWorld } from "@/features/worlds/data";
import { ShareMaps } from "@/features/players/sharing";
import { early } from "@/lib/early";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Maps") };

type Props = PageProps<"/w/[worldId]/maps">;

export default function MapsPage(props: Props) {
  return (
    <Maps {...props} />
  );
}

async function Maps({ params, searchParams }: Props) {
  const { worldId } = await params;
  const sp = await searchParams;
  const session = typeof sp.s === "string" ? sp.s : "";
  const mapsLoad = early(listMaps(worldId));
  const world = await getWorld(worldId);
  if (!world) notFound();
  const maps = await mapsLoad;
  return (
    <>
      <MapGallery maps={maps} focus={typeof sp.in === "string" ? sp.in : undefined} basePath={`/w/${worldId}/maps`} session={session} assetsHref={`/w/${worldId}/assets`}
        action={<NewMapButton worldId={worldId} importHref={`/w/${worldId}/assets?add=map`} buildHref={`/w/${worldId}/maps/build`} open={sp.new === "1"} />}
      />
      <Suspense fallback={null}>
        <ShareMaps world={world} query={sp.campaign} />
      </Suspense>
    </>
  );
}
