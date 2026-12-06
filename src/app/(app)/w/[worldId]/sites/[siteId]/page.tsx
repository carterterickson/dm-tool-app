import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { getSite } from "@/features/dungeons/data";
import { LiveDungeonRun } from "@/features/dungeons/live-run";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Run dungeon") };

type Props = PageProps<"/w/[worldId]/sites/[siteId]">;

export default function SitePage(props: Props) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted">Opening the dungeon…</p>}>
      <SiteView {...props} />
    </Suspense>
  );
}

/** ?s=<sessionId> reveals rooms in that session's fog; without it, the prep copy. */
async function SiteView({ params, searchParams }: Props) {
  const { worldId, siteId } = await params;
  const sp = await searchParams;
  const sessionId = z.uuid().safeParse(sp.s).success ? (sp.s as string) : null;
  if (!z.uuid().safeParse(siteId).success) notFound();
  const site = await getSite(siteId, sessionId);
  if (!site || site.worldId !== worldId) notFound();
  return <LiveDungeonRun site={site} sessionId={sessionId} loreHref={`/w/${worldId}/lore`} mapHref={`/w/${worldId}/maps`} />;
}
