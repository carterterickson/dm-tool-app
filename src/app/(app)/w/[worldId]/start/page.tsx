import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/ui/back-link";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { startCampaign } from "@/features/start/actions";
import { Housekeeping } from "@/features/start/housekeeping";
import { getPack, PACKS } from "@/features/systems";
import { getWorld, listWorlds, requireUser } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Start a campaign") };

type Props = PageProps<"/w/[worldId]/start">;

export default function StartPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Start {...props} />
    </Suspense>
  );
}

async function Start({ params }: Props) {
  const { worldId } = await params;
  const [world, worlds, { supabase }] = await Promise.all([getWorld(worldId), listWorlds(), requireUser()]);
  if (!world) notFound();
  const { data: setting } = await supabase.from("entities").select("fields").eq("world_id", worldId).eq("type", "setting").is("archived_at", null).order("created_at").limit(1).maybeSingle();
  const system = getPack(((setting?.fields ?? {}) as Record<string, string>).system).id;
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6">
      <BackLink href={`/w/${worldId}`} label={world.name} className="-mb-2" />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Start a campaign</h1>
        <p className="text-sm text-muted">A minute of housekeeping, then the path that fits how you&apos;ll start.</p>
      </div>
      <Housekeeping
        worldId={worldId}
        worlds={worlds.filter((w) => !w.archived_at).map((w) => ({ id: w.id, name: w.name }))}
        systems={PACKS.map((p) => ({ id: p.id, name: p.name }))}
        system={system}
        action={startCampaign}
      />
    </main>
  );
}
