import type { Metadata } from "next";
import { Suspense } from "react";
import { loadPlay } from "@/features/players/load";
import { PlayerShell } from "@/features/players/player-shell";
import { playHref } from "@/features/players/wiki";
import { PlayerGuide } from "@/features/zero/player-guide";
import { GUIDE_TYPE } from "@/features/zero/zero";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Campaign guide") };

type Props = PageProps<"/play/[campaignId]/guide">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted">Loading…</p>}>
      <Guide {...props} />
    </Suspense>
  );
}

async function Guide({ params }: Props) {
  const { campaignId } = await params;
  const { campaign, rows } = await loadPlay(campaignId);
  const full = rows.filter((r) => r.tier === "full");
  const row = full.find((r) => r.type === GUIDE_TYPE && r.campaign_id === campaignId);
  const str = (v: unknown) => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter((e): e is [string, string] => typeof e[1] === "string"));
  return (
    <PlayerShell campaign={campaign} tab="more" wide={false} back={{ href: `/play/${campaign.id}/more`, label: "More" }}>
      <h1 className="text-2xl font-semibold tracking-tight">Campaign guide</h1>
      <PlayerGuide
        guide={row ? { id: row.id, name: row.name, summary: row.summary, fields: str(row.fields) } : null}
        truths={full.filter((r) => r.tags.includes("truth")).map((r) => ({ id: r.id, name: r.name, summary: r.summary }))}
        houseRules={full.filter((r) => r.type === "house_rule").map((r) => ({ id: r.id, name: r.name, summary: r.summary }))}
        wikiHref={(id) => playHref(campaignId, `/wiki/${id}`)}
        pitchHref={(type) => playHref(campaignId, `/pitch?type=${type}`)}
      />
    </PlayerShell>
  );
}
