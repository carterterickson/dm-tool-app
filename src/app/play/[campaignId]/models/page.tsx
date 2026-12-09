import type { Metadata } from "next";
import { Suspense } from "react";
import { myModelRequests } from "@/features/models3d/data";
import { EntryPicker } from "@/features/models3d/entry-picker";
import { entryGroups } from "@/features/models3d/groups";
import { MyRequests } from "@/features/models3d/player-models";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("3D models") };

type Props = PageProps<"/play/[campaignId]/models">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Models {...props} />
    </Suspense>
  );
}

async function Models({ params }: Props) {
  const { campaignId } = await params;
  const { campaign, rows } = await loadPlay(campaignId);
  const mine = await myModelRequests(campaignId);
  return (
    <PlayerShell campaign={campaign} tab="models" wide={false}>
      <h1 className="text-2xl font-semibold tracking-tight">Pictures and 3D models</h1>
      <p className="text-sm text-muted">Ask your DM for a picture or a 3D model of your character or anything in your wiki. Your DM approves each one before it’s made.</p>
      <EntryPicker groups={entryGroups(rows)} href={`/play/${campaignId}/models/new?entity={id}&medium=picture`} label="Ask for a picture of" />
      <EntryPicker groups={entryGroups(rows)} href={`/play/${campaignId}/models/new?entity={id}`} />
      <h2 className="text-base font-semibold">Your requests</h2>
      <MyRequests campaignId={campaignId} rows={mine} />
    </PlayerShell>
  );
}
