import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { featureReady } from "@/features/ai/client";
import { getWorld } from "@/features/worlds/data";
import { addBuildEntry, saveAnswer, saveBonds, saveBuildFields, saveGuide, savePcFields } from "@/features/zero/actions";
import { zeroData } from "@/features/zero/data";
import { ZeroHub } from "@/features/zero/zero-hub";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Session zero") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/zero">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted">Loading…</p>}>
      <Zero {...props} />
    </Suspense>
  );
}

async function Zero({ params }: Props) {
  const { worldId, campaignId } = await params;
  const world = await getWorld(worldId);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!world || !campaign) notFound();
  const [data, ai] = await Promise.all([zeroData(worldId, campaignId), featureReady("zero")]);
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <div className="flex flex-col gap-1">
        <Link href={`/w/${worldId}/c/${campaignId}`} className="text-sm text-muted hover:underline">
          {campaign.name}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Session zero</h1>
        <p className="text-sm text-muted">One meeting in two parts: first the pitch, tone and safety, then the world, goals and party links you build together. Split it over two evenings if you like.</p>
      </div>
      <ZeroHub
        worldId={worldId}
        campaignId={campaignId}
        pitch={data.pitch}
        guide={data.guide}
        pcs={data.pcs}
        answers={data.answers}
        cast={data.cast}
        factions={data.factions}
        actions={{ saveGuide, savePcFields, saveBonds, saveAnswer, saveBuildFields, addBuildEntry }}
        playerGuideHref={`/play/${campaignId}/guide`}
        ai={ai}
      />
    </main>
  );
}
