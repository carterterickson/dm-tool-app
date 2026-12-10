import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { entityIndex } from "@/features/lore/data";
import { makeResolver } from "@/features/lore/resolver";
import { playedSessions } from "@/features/memory/data";
import { Chronicle } from "@/features/memory/views";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Story so far") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/chronicle">;

export default function ChroniclePage(props: Props) {
  return (
    <ChronicleBody {...props} />
  );
}

async function ChronicleBody({ params }: Props) {
  const { worldId, campaignId } = await params;
  const [world, sessions, index] = await Promise.all([getWorld(worldId), playedSessions(campaignId), entityIndex(worldId)]);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!world || !campaign) notFound();
  const base = `/w/${worldId}/c/${campaignId}`;
  return (
    <>
      <main className="flex w-full max-w-3xl flex-col gap-6 px-4 sm:px-8 py-6">
        <Chronicle sessions={sessions} resolve={makeResolver(worldId, index)} base={base} />
      </main>
    </>
  );
}
