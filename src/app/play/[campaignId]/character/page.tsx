import type { Metadata } from "next";
import { Suspense } from "react";
import { saveSheet } from "@/features/players/actions";
import { mySheets } from "@/features/players/data";
import { DmPickPlayer } from "@/features/players/dm-pick";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { CharacterSheetForm } from "@/features/players/player-views";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Character") };

type Props = PageProps<"/play/[campaignId]/character">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Character {...props} />
    </Suspense>
  );
}

async function Character({ params }: Props) {
  const { campaignId } = await params;
  const { campaign } = await loadPlay(campaignId);
  const sheets = await mySheets(campaignId);
  return (
    <PlayerShell campaign={campaign} tab="character">
      {sheets.length === 0 ? (
        campaign.isDm && !campaign.preview ? (
          <DmPickPlayer campaignId={campaignId} what="character sheet" page="/character" />
        ) : (
          <p className="text-muted">Your DM hasn&apos;t linked a character to you yet. Ask them to pick you on their Players page.</p>
        )
      ) : (
        sheets.map((s) => <CharacterSheetForm key={s.entityId} campaignId={campaignId} sheet={s} save={saveSheet} />)
      )}
    </PlayerShell>
  );
}
