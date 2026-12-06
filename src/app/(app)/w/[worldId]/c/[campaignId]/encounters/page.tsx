import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createEncounter } from "@/features/encounters/actions";
import { campaignEncounters, monstersFor } from "@/features/encounters/data";
import { EncounterList } from "@/features/encounters/encounter-list";
import { partyProfile } from "@/features/encounters/encounter";
import { listEntities } from "@/features/lore/data";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Encounters") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/encounters">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted">Loading…</p>}>
      <Encounters {...props} />
    </Suspense>
  );
}

async function Encounters({ params }: Props) {
  const { worldId, campaignId } = await params;
  const [world, encounters, rows] = await Promise.all([getWorld(worldId), campaignEncounters(campaignId), listEntities(worldId, { types: ["pc", "setting"] })]);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!world || !campaign) notFound();
  const monsters = await monstersFor(encounters.flatMap((e) => e.groups));
  const pcs = rows.filter((r) => r.type === "pc" && r.campaign_id === campaignId);
  const setting = rows.find((r) => r.type === "setting");
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <div className="flex flex-col gap-1">
        <Link href={`/w/${worldId}/c/${campaignId}`} className="text-sm text-muted hover:underline">
          {campaign.name}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Encounters</h1>
        <p className="text-sm text-muted">Build fights ahead of time, check them against the party, then add them to initiative from the cockpit.</p>
      </div>
      <EncounterList
        worldId={worldId}
        campaignId={campaignId}
        encounters={encounters}
        monsters={monsters}
        party={partyProfile(pcs)}
        system={(setting?.fields as Record<string, string> | null)?.system}
        create={createEncounter}
      />
    </main>
  );
}
