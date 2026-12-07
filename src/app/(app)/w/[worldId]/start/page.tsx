import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/ui/back-link";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { LeaveLink } from "@/features/start/leave-link";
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
  const live = worlds.filter((w) => !w.archived_at);
  // Each world's own system, so picking another world shows (and keeps) that world's system.
  const { data: settings } = await supabase.from("entities").select("world_id, fields, created_at").in("world_id", live.map((w) => w.id)).eq("type", "setting").is("archived_at", null).order("created_at");
  const systemOf: Record<string, string> = {};
  for (const w of live) systemOf[w.id] = getPack(undefined).id;
  for (const s of [...(settings ?? [])].reverse()) systemOf[s.world_id] = getPack(((s.fields ?? {}) as Record<string, string>).system).id;
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6">
      <BackLink href={`/w/${worldId}`} label={world.name} className="-mb-2" />
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Start a campaign</h1>
          <p className="text-sm text-muted">A minute of housekeeping, then the path that fits how you&apos;ll start.</p>
        </div>
        <LeaveLink href={`/w/${worldId}`} label="Leave without starting a campaign" />
      </div>
      <Housekeeping
        worldId={worldId}
        worlds={live.map((w) => ({ id: w.id, name: w.name }))}
        systems={PACKS.map((p) => ({ id: p.id, name: p.name }))}
        systemOf={systemOf}
        action={startCampaign}
      />
    </main>
  );
}
