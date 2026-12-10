import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getMap, listMaps, runHref, tokenArt } from "@/features/assets/data";
import type { CombatState } from "@/features/combat/combat";
import { partyProfile } from "@/features/encounters/encounter";
import { entityIndex, listEntities } from "@/features/lore/data";
import { LiveMap } from "@/features/maps/live-map";
import { LiveWorldMap } from "@/features/maps/live-world-map";
import { campaignPlaces } from "@/features/places/data";
import { activeCombat } from "@/features/sessions/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Battle map") };

type Props = PageProps<"/w/[worldId]/maps/[mapId]">;

export default function MapPage(props: Props) {
  return (
    <MapView {...props} />
  );
}

/** ?s=<sessionId> runs the map for that session: its own fog and tokens, plus the live fight. */
async function MapView({ params, searchParams }: Props) {
  const { worldId, mapId } = await params;
  const sp = await searchParams;
  const sessionId = z.uuid().safeParse(sp.s).success ? (sp.s as string) : null;
  if (!z.uuid().safeParse(mapId).success) notFound();
  const [found, combat, art, allMaps, run, people] = await Promise.all([
    getMap(mapId, sessionId),
    sessionId ? activeCombat(sessionId) : null,
    tokenArt(worldId),
    listMaps(worldId),
    sessionId ? runHref(sessionId) : null,
    listEntities(worldId, { types: ["pc", "setting"] }),
  ]);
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
        party={mapParty(people, run)}
        // A redrawn picture (Edit design) starts the map view fresh instead of keeping the old size.
        key={`${found.map.image?.src ?? ""}|${JSON.stringify(found.map.grid)}`}
        map={found.map}
        initialState={found.state}
        sessionId={sessionId}
        art={art}
        combat={combat ? (combat.state as unknown as CombatState) : null}
        combatId={combat?.id}
        backHref={backHref}
          backLabel={backLabel}
        maps={allMaps.filter((m) => m.id !== mapId).map((m) => ({ id: m.id, name: m.name }))}
        editHref={found.map.tags.includes("built") && !sessionId ? `/w/${worldId}/maps/build?map=${mapId}` : undefined}
      />
    </>
  );
}

/**
 * The party the fight's difficulty is rated against: the session's campaign, else the campaign
 * with the most PCs (a map can be opened outside a session).
 */
function mapParty(people: { id: string; type: string; summary: string | null; status: string | null; name: string; campaign_id: string | null; fields: unknown }[], run: string | null) {
  const pcs = people.filter((p) => p.type === "pc");
  const counts = new Map<string, number>();
  for (const p of pcs) if (p.campaign_id) counts.set(p.campaign_id, (counts.get(p.campaign_id) ?? 0) + 1);
  const campaign = run?.match(/\/c\/([0-9a-f-]{36})\//)?.[1] ?? [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  const setting = people.find((p) => p.type === "setting");
  return {
    campaignId: campaign ?? null,
    levels: partyProfile(pcs.filter((p) => p.campaign_id === campaign).map((p) => ({ name: p.name, summary: p.summary ?? "", status: p.status ?? "" }))).levels,
    system: (setting?.fields as Record<string, string> | null)?.system ?? null,
    // The PCs join the turn order on the map (#545), with Run's numbers (sheet HP, AC, initiative bonus).
    pcs: pcs
      .filter((p) => p.campaign_id === campaign && !["retired", "dead", "absent"].includes(p.status ?? ""))
      .map((p) => {
        const f = (p.fields ?? {}) as Record<string, string>;
        return { id: p.id, name: p.name, hpMax: Number(f.hp_max) || 10, ac: Number(f.ac) || null, initBonus: Number(f.init) || 0 };
      }),
  };
}
