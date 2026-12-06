import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { livingStory } from "@/features/story/data";
import { NewsSheet } from "@/features/story/news-sheet";
import { PrintButton } from "@/features/story/print-button";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("News sheet") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/world/news">;

/** Printable news sheet for the players. No app shell, so it prints or casts cleanly. */
export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Body {...props} />
    </Suspense>
  );
}

async function Body({ params }: Props) {
  const { worldId, campaignId } = await params;
  const world = await getWorld(worldId);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!world || !campaign) notFound();
  const { rows } = await livingStory(worldId, campaignId);
  return (
    <main className="flex flex-col gap-4 px-4 py-6">
      <PrintButton back={`/w/${worldId}/c/${campaignId}/world`} />
      <NewsSheet title={`The ${world.name.replace(/^the\s+/i, "")} Crier`} rows={rows} />
    </main>
  );
}
