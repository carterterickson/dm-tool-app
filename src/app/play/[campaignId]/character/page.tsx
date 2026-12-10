import type { Metadata } from "next";
import { Suspense } from "react";
import { saveSheet } from "@/features/players/actions";
import { mySheets } from "@/features/players/data";
import { DmPickPlayer } from "@/features/players/dm-pick";
import { loadPlay } from "@/features/players/load";
import { fieldsOf, playHref } from "@/features/players/wiki";
import { PlayerShell } from "@/features/players/player-shell";
import { CharacterSheetForm } from "@/features/players/player-views";
import { spellDetailsForSheet } from "@/features/players/sheet5e/spell-details";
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

async function Character({ params, searchParams }: Props) {
  const { campaignId } = await params;
  const build = (await searchParams).build === "1";
  const { campaign, rows } = await loadPlay(campaignId);
  // World rules decide the sheet: 5e (the default) gets the full sheet, rules-light the short one.
  const system = fieldsOf(rows.find((r) => r.type === "setting")?.fields ?? null).system;
  const sheets = await mySheets(campaignId);
  return (
    <PlayerShell campaign={campaign} tab="character" wide={system === "rules-light" || build ? true : "full"}>
      {sheets.length === 0 ? (
        campaign.isDm && !campaign.preview ? (
          <DmPickPlayer campaignId={campaignId} what="character sheet" page="/character" />
        ) : (
          <p className="text-muted">Your DM hasn&apos;t linked a character to you yet. Ask them to pick you on their Players page.</p>
        )
      ) : (
        sheets.map((s) => (
          <CharacterSheetForm
            key={s.entityId}
            campaignId={campaignId}
            sheet={s}
            save={saveSheet}
            system={system}
            build={build}
            rows={rows}
            details={spellDetailsForSheet(s.spells, s.dnd5e)}
            basePath={playHref(campaignId, "/character")}
          />
        ))
      )}
    </PlayerShell>
  );
}
