import { CharacterPick } from "@/features/players/character-pick";
import type { Metadata } from "next";
import { Suspense } from "react";
import { mySheets, spellLines } from "@/features/players/data";
import { DmPickPlayer } from "@/features/players/dm-pick";
import { lastPlayed, loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { AidsView } from "@/features/players/player-views";
import { fieldsOf } from "@/features/players/wiki";
import { spellDetailsForSheet } from "@/features/players/sheet5e/spell-details";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("My turn") };

type Props = PageProps<"/play/[campaignId]/aids">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Aids {...props} />
    </Suspense>
  );
}

async function Aids({ params }: Props) {
  const { campaignId } = await params;
  const { campaign, rows } = await loadPlay(campaignId);
  const system = fieldsOf(rows.find((r) => r.type === "setting")?.fields ?? null).system;
  const [sheets, { last }] = await Promise.all([mySheets(campaignId), lastPlayed(campaignId)]);
  const withSpells = await Promise.all(sheets.map(async (s) => ({ s, spells: await spellLines(s.spells) })));
  return (
    <PlayerShell campaign={campaign} tab="aids">
      {sheets.length === 0 &&
        (campaign.isDm && !campaign.preview ? (
          <DmPickPlayer campaignId={campaignId} what="turn card" page="/aids" />
        ) : (
          <CharacterPick campaignId={campaignId} />
        ))}
      {withSpells.map(({ s, spells }) => (
        <AidsView key={s.entityId} sheet={s} spells={spells} details={spellDetailsForSheet(s.spells, s.dnd5e)} campaignId={campaignId} system={system} seed={`session-${last?.number ?? 0}`} />
      ))}
    </PlayerShell>
  );
}
