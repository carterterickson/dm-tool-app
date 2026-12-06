import type { Metadata } from "next";
import { Suspense } from "react";
import { deleteJournal, saveJournal } from "@/features/players/actions";
import { journals, roster } from "@/features/players/data";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { JournalView } from "@/features/players/player-views";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Journal") };

type Props = PageProps<"/play/[campaignId]/journal">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Journal {...props} />
    </Suspense>
  );
}

async function Journal({ params }: Props) {
  const { campaignId } = await params;
  const { campaign } = await loadPlay(campaignId);
  const [entries, people] = await Promise.all([journals(campaignId), roster(campaignId)]);
  const names = Object.fromEntries(people.map((p) => [p.user_id, p.display_name]));
  return (
    <PlayerShell campaign={campaign} tab="journal">
      <JournalView campaignId={campaignId} me={campaign.userId} entries={entries} names={names} save={saveJournal} remove={deleteJournal} />
    </PlayerShell>
  );
}
