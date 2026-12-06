import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { upcomingMentions, worldbuildingRows, worldLinks, worldSessions } from "@/features/worldbuilding/data";
import { isSection, WorldbuildingSection } from "@/features/worldbuilding/views/section";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Worldbuilding") };

type Props = PageProps<"/w/[worldId]/build/[[...section]]">;

export default function WorldbuildingPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Worldbuilding {...props} />
    </Suspense>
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
  const [rows, sessions, links, upcoming] = await Promise.all([
    worldbuildingRows(worldId, section),
    dated ? worldSessions(ids) : Promise.resolve([]),
    section === "health" ? worldLinks(worldId) : Promise.resolve([]),
    section === "health" ? upcomingMentions(ids) : Promise.resolve([]),
  ]);
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  const campaignId = str(sp.campaign);
  return (
    <>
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
      />
    </>
  );
}
