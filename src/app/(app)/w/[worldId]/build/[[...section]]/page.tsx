import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { featureReady } from "@/features/ai/client";
import { partySheetStats } from "@/features/party/data";
import { findDuplicates, withoutSettled } from "@/features/lore/duplicates";
import { LORE_TYPES } from "@/features/lore/registry";
import { settledPairs } from "@/features/lore/relations-data";
import { RULE_TYPE, worldGaps } from "@/features/worldbuilding/buddy";
import { upcomingMentions, worldbuildingRows, worldLinks, worldSessions } from "@/features/worldbuilding/data";
import { isSection, WorldbuildingSection } from "@/features/worldbuilding/views/section";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Worldbuilding") };

type Props = PageProps<"/w/[worldId]/build/[[...section]]">;

const LORE = new Set(LORE_TYPES.map((t) => t.key));

export default function WorldbuildingPage(props: Props) {
  return (
    <Worldbuilding {...props} />
  );
}

async function Worldbuilding({ params, searchParams }: Props) {
  const { worldId, section: parts } = await params;
  const sp = await searchParams;
  const section = parts?.[0] ?? "";
  if (!isSection(section) || (parts?.length ?? 0) > 1) notFound();
  const world = await getWorld(worldId);
  if (!world) notFound();
  const campaigns = world.campaigns.filter((c) => !c.archived_at);
  const ids = campaigns.map((c) => c.id);
  const dated = section === "calendar" || section === "timeline";
  const linked = section === "health" || section === "";
  const [rows, sessions, links, upcoming, settled, ai] = await Promise.all([
    worldbuildingRows(worldId, section),
    dated ? worldSessions(ids) : Promise.resolve([]),
    linked ? worldLinks(worldId) : Promise.resolve([]),
    linked ? upcomingMentions(ids) : Promise.resolve([]),
    section === "" ? settledPairs(worldId) : Promise.resolve(new Set<string>()),
    section === "" || section === "rules" ? featureReady("worldbuild") : Promise.resolve({ ready: false }),
  ]);
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  // Party stats read the players' sheets (card #534).
  const sheets = section === "systems" ? await partySheetStats(rows.filter((r) => r.type === "pc").map((r) => r.id)) : {};
  const campaignId = str(sp.campaign);
  const base = `/w/${worldId}/build`;
  const gaps =
    section === ""
      ? worldGaps({
          rows,
          links,
          upcoming: new Set(upcoming),
          rules: rows.filter((r) => r.type === RULE_TYPE),
          dupCount: withoutSettled(findDuplicates(rows.filter((r) => LORE.has(r.type)).map((r) => ({ ...r, aliases: r.aliases ?? [] }))), settled).length,
          inboxCount: rows.filter((r) => r.type === "inbox").length,
          base,
          worldBase: `/w/${worldId}`,
        })
      : [];
  return (
    <WorldbuildingSection
      worldId={worldId}
      section={section}
      rows={rows}
      campaigns={campaigns}
      campaignId={campaigns.some((c) => c.id === campaignId) ? campaignId : undefined}
      domain={str(sp.domain)}
      sessions={sessions}
      links={links}
      upcoming={upcoming}
      month={str(sp.m)}
      zoom={str(sp.zoom)}
      about={str(sp.about)}
      gaps={gaps}
      ai={ai}
      sheets={sheets}
    />
  );
}
