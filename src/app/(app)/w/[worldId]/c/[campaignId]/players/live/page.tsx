import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LiveRelay } from "@/features/players/live-relay";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { LocalDevNotice } from "@/components/ui/local-dev-notice";

export const metadata: Metadata = { title: pageTitle("Phones") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/players/live">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Relay {...props} />
    </Suspense>
  );
}

/** Small window the DM keeps open during play; it mirrors the TV onto player phones. */
async function Relay({ params }: Props) {
  const { worldId, campaignId } = await params;
  const world = await getWorld(worldId);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!campaign) notFound();
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? ""}`;
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-6">
      <LocalDevNotice what="The live table" />
      <div>
        <p className="text-xs text-muted">{campaign.name}</p>
        <h1 className="text-xl font-semibold tracking-tight">Phones at the table</h1>
      </div>
      <LiveRelay campaignId={campaignId} playUrl={`${origin}/play/${campaignId}/live`} />
    </main>
  );
}
