import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { getMap, listMaps, runHref, tokenArt } from "@/features/assets/data";
import type { CombatState } from "@/features/combat/combat";
import { entityIndex } from "@/features/lore/data";
import { LiveMap } from "@/features/maps/live-map";
import { LiveWorldMap } from "@/features/maps/live-world-map";
import { campaignPlaces } from "@/features/places/data";
import { activeCombat } from "@/features/sessions/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Battle map") };

type Props = PageProps<"/w/[worldId]/maps/[mapId]">;

export default function MapPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Opening the map…" />}>
      <MapView {...props} />
    </Suspense>
  );
}

/** ?s=<sessionId> runs the map for that session: its own fog and tokens, plus the live fight. */
async function MapView({ params, searchParams }: Props) {
  const { worldId, mapId } = await params;
  const sp = await searchParams;
  const sessionId = z.uuid().safeParse(sp.s).success ? (sp.s as string) : null;
  if (!z.uuid().safeParse(mapId).success) notFound();
  const [found, combat, art, allMaps, run] = await Promise.all([getMap(mapId, sessionId), sessionId ? activeCombat(sessionId) : null, tokenArt(worldId), listMaps(worldId), sessionId ? runHref(sessionId) : null]);
  if (!found || found.map.worldId !== worldId) notFound();
  // Opened mid-session (?s=), the way back is the Run cockpit, not the map list.
  const backHref = run ?? `/w/${worldId}/maps`;
  const backLabel = run ? "Run" : "Maps";
  if (found.map.kind === "world" && found.map.image) {
    const maps = allMaps;
    const [index, campaigns] = await Promise.all([entityIndex(worldId), campaignPlaces(worldId)]);
    // The party marker follows ?campaign=, else the world's first campaign.
    const campaign = campaigns.find((c) => c.id === sp.campaign) ?? campaigns[0];
    return (
      <>
        <LiveWorldMap
          worldId={worldId}
          map={found.map}
          maps={maps.filter((m) => m.id !== mapId).map((m) => ({ id: m.id, name: m.name }))}
          index={index}
          backHref={backHref}
          backLabel={backLabel}
          campaign={campaign}
        />
      </>
    );
  }
  return (
    <>
      <LiveMap
        // A redrawn picture (Edit design) starts the map view fresh instead of keeping the old size.
        key={`${found.map.image?.src ?? ""}|${JSON.stringify(found.map.grid)}`}
        map={found.map}
        initialState={found.state}
        sessionId={sessionId}
        art={art}
        combat={combat ? (combat.state as unknown as CombatState) : null}
        backHref={backHref}
          backLabel={backLabel}
        maps={allMaps.filter((m) => m.id !== mapId).map((m) => ({ id: m.id, name: m.name }))}
        editHref={found.map.tags.includes("built") && !sessionId ? `/w/${worldId}/maps/build?map=${mapId}` : undefined}
      />
    </>
  );
}
