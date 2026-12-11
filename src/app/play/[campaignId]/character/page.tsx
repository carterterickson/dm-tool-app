import { CharacterPick } from "@/features/players/character-pick";
import type { Metadata } from "next";
import { Suspense } from "react";
import { saveSheet } from "@/features/players/actions";
import { journals, mySheets } from "@/features/players/data";
import { QUICK_NOTE } from "@/features/players/aids";
import { DmPickPlayer } from "@/features/players/dm-pick";
import { loadPlay } from "@/features/players/load";
import { fieldsOf, playHref } from "@/features/players/wiki";
import { PlayerShell } from "@/features/players/player-shell";
import { CharacterSheetForm } from "@/features/players/player-views";
import { PagePrivacy } from "@/features/players/page-privacy";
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
  const system = fieldsOf(
    rows.find((r) => r.type === "setting")?.fields ?? null,
  ).system;
  const [sheets, js] = await Promise.all([
    mySheets(campaignId),
    build ? [] : journals(campaignId).catch(() => []),
  ]);
  // Quick notes made from the sheet (card #532): this player's own, newest first.
  const notes = js
    .filter((j) => j.user_id === campaign.userId && j.title === QUICK_NOTE)
    .map((j) => ({ id: j.id, body: j.body, at: j.created_at }));
  return (
    <PlayerShell
      campaign={campaign}
      tab="character"
      wide={system === "rules-light" || build ? true : "full"}
    >
      {sheets.length === 0 ? (
        campaign.isDm && !campaign.preview ? (
          <DmPickPlayer
            campaignId={campaignId}
            what="character sheet"
            page="/character"
          />
        ) : (
          <CharacterPick campaignId={campaignId} />
        )
      ) : (
        sheets.map((s) => (
          <div key={s.entityId} className="flex flex-col gap-3">
            {!campaign.preview && !build && (
              <PagePrivacy
                campaignId={campaignId}
                entityId={s.entityId}
                privacy={s.privacy}
              />
            )}
            <CharacterSheetForm
              campaignId={campaignId}
              sheet={s}
              save={saveSheet}
              system={system}
              build={build}
              rows={rows}
              details={spellDetailsForSheet(s.spells, s.dnd5e)}
              basePath={playHref(campaignId, "/character")}
              notes={notes}
              preview={!!campaign.preview}
            />
          </div>
        ))
      )}
    </PlayerShell>
  );
}
