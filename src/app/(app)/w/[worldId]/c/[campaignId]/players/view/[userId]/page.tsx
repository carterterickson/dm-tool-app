import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { playerCampaign, roster, wiki } from "@/features/players/data";
import { lastPlayed } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { PlayerHome, WikiIndex } from "@/features/players/player-views";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("View as player") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/players/view/[userId]">;

/** "View as player" (F-10.02): the DM sees exactly the rows player_wiki() gives that player. */
export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <ViewAs {...props} />
    </Suspense>
  );
}

async function ViewAs({ params }: Props) {
  const { worldId, campaignId, userId } = await params;
  const campaign = await playerCampaign(campaignId);
  if (!campaign) notFound();
  const [rows, people, { last, since }] = await Promise.all([
    wiki(campaignId, userId).catch(() => null),
    roster(campaignId),
    lastPlayed(campaignId),
  ]);
  if (!rows) notFound();
  const who = people.find((p) => p.user_id === userId)?.display_name || "this player";
  return (
    <PlayerShell
      campaign={campaign}
      tab="home"
      banner={
        <div className="border-b border-dm-only-line bg-dm-only-soft px-4 py-2 text-center text-sm text-dm-only">
          Viewing as {who}. This is exactly what they can see.{" "}
          <Link href={`/w/${worldId}/c/${campaignId}/players`} className="underline">
            Back to Players
          </Link>
        </div>
      }
    >
      <PlayerHome campaignId={campaignId} rows={rows} since={since} nudges={[]} lastSession={last} />
      <WikiIndex campaignId={campaignId} rows={rows} />
    </PlayerShell>
  );
}
