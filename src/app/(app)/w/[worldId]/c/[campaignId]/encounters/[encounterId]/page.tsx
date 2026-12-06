import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { findMonsters, monsterById, saveFoes } from "@/features/encounters/actions";
import { campaignEncounters, monstersFor } from "@/features/encounters/data";
import { partyProfile } from "@/features/encounters/encounter";
import { EncounterBuilder } from "@/features/encounters/encounter-builder";
import { listEntities } from "@/features/lore/data";
import { listSessions } from "@/features/sessions/data";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Encounter") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/encounters/[encounterId]">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted">Loading…</p>}>
      <Encounter {...props} />
    </Suspense>
  );
}

async function Encounter({ params }: Props) {
  const { worldId, campaignId, encounterId } = await params;
  // One round of queries, then the monsters (#126: the page used to wait on four in a row).
  const [world, [encounter], rows, sessions] = await Promise.all([
    getWorld(worldId),
    campaignEncounters(campaignId, [encounterId]),
    listEntities(worldId, { types: ["pc", "setting"] }),
    listSessions(campaignId),
  ]);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!world || !campaign || !encounter) notFound();
  const monsters = await monstersFor(encounter.groups);
  const next = [...sessions].reverse().find((s) => s.status !== "played");
  const setting = rows.find((r) => r.type === "setting");
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pt-6">
      <div className="flex flex-col gap-1">
        <BackLink href={`/w/${worldId}/c/${campaignId}/encounters`} label="Encounters" />
        <h1 className="text-2xl font-semibold tracking-tight">{encounter.name}</h1>
        <p className="text-sm text-muted">
          {encounter.summary || "Add monsters, set tactics and waves, and watch the difficulty."}{" "}
          <Link href={`/w/${worldId}/lore/${encounter.id}`} className="underline">
            Terrain, morale and treasure
          </Link>
        </p>
      </div>
      <EncounterBuilder
        worldId={worldId}
        campaignId={campaignId}
        encounter={encounter}
        monsters={monsters}
        party={partyProfile(rows.filter((r) => r.type === "pc" && r.campaign_id === campaignId))}
        system={(setting?.fields as Record<string, string> | null)?.system}
        actions={{ saveFoes, findMonsters, monsterById }}
        runHref={next ? `/w/${worldId}/c/${campaignId}/s/${next.id}/run` : undefined}
      />
    </main>
  );
}
