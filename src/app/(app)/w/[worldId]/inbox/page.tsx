import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { entityIndex, readBody } from "@/features/lore/data";
import { Inbox } from "@/features/lore/inbox";
import { FromPlayers, type PlayerEntry } from "@/features/inbox/from-players";
import { makeResolver } from "@/features/lore/resolver";
import { getWorld, requireUser } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { featureReady } from "@/features/ai/client";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Inbox") };

type Props = PageProps<"/w/[worldId]/inbox">;

export default function InboxPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <InboxLoader {...props} />
    </Suspense>
  );
}

async function InboxLoader({ params }: Props) {
  const { worldId } = await params;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const { supabase } = await requireUser();
  const campaigns = world.campaigns.filter((c) => !c.archived_at);
  const campaignName = new Map(campaigns.map((c) => [c.id, c.name]));
  const [{ data }, index, { data: upcoming }, aiPhoto] = await Promise.all([
    supabase.from("entities").select("id, name, body, fields, created_at").eq("world_id", worldId).eq("type", "inbox").is("archived_at", null).order("created_at", { ascending: false }),
    entityIndex(worldId),
    supabase
      .from("sessions")
      .select("id, number, title, campaign_id")
      .in("campaign_id", campaigns.length ? campaigns.map((c) => c.id) : ["00000000-0000-0000-0000-000000000000"])
      .in("status", ["planned", "prepped"])
      .order("number")
      .limit(20),
    featureReady("inbox"),
  ]);
  // Players' wiki entries waiting on the DM, newest first (RLS shows only campaigns this DM runs).
  const { data: pitches } = campaigns.length
    ? await supabase.from("proposals").select("id, campaign_id, author_name, kind, entity_type, name, body, target_id, status").in("campaign_id", campaigns.map((c) => c.id)).eq("source", "player").in("status", ["pending", "changes"]).order("created_at", { ascending: false }).limit(30)
    : { data: [] };
  const targetIds = [...new Set((pitches ?? []).map((p) => p.target_id).filter((x): x is string => !!x))];
  const { data: targetRows } = targetIds.length ? await supabase.from("entities").select("id, name").in("id", targetIds) : { data: [] as { id: string; name: string }[] };
  const targetName = new Map((targetRows ?? []).map((t) => [t.id, t.name]));
  const fromPlayers: PlayerEntry[] = (pitches ?? []).map((p) => ({
    id: p.id,
    campaignId: p.campaign_id,
    campaignName: campaignName.get(p.campaign_id) ?? "Campaign",
    author: p.author_name,
    kind: p.kind,
    type: p.entity_type,
    name: p.name,
    target: p.target_id ? targetName.get(p.target_id) : undefined,
    body: p.body,
    changes: p.status === "changes",
  }));
  const targets = index.filter((e) => e.type !== "inbox").map((e) => ({ id: e.id, name: e.name, type: e.type }));
  const sessions = (upcoming ?? []).map((x) => ({
    id: x.id,
    label: `${campaignName.get(x.campaign_id) ?? "Campaign"} · Session ${x.number}${x.title ? `: ${x.title}` : ""}`,
  }));
  // Photos of notes: a signed thumbnail to show and the full-size file to open, for an hour.
  const photoIds = [...new Set((data ?? []).map((r) => String((r.fields as Record<string, unknown> | null)?.photo ?? "")).filter(Boolean))];
  const { data: photoRows } = photoIds.length ? await supabase.from("assets").select("id, path, thumb_path").in("id", photoIds) : { data: [] };
  const paths = [...new Set((photoRows ?? []).flatMap((a) => [a.thumb_path || a.path, a.path]))];
  const { data: signed } = paths.length ? await supabase.storage.from("assets").createSignedUrls(paths, 3600) : { data: [] };
  const urlByPath = new Map((signed ?? []).flatMap((x) => (x.signedUrl && x.path ? [[x.path, x.signedUrl] as const] : [])));
  const photoUrl = new Map((photoRows ?? []).map((a) => [a.id, urlByPath.get(a.thumb_path || a.path) ?? null]));
  const photoFull = new Map((photoRows ?? []).map((a) => [a.id, urlByPath.get(a.path) ?? null]));
  const ideas = (data ?? []).map((r) => {
    const guesses = String((r.fields as Record<string, unknown> | null)?.guesses ?? "");
    const fields = Object.fromEntries(Object.entries((r.fields ?? {}) as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string"));
    return { id: r.id, name: r.name, created_at: r.created_at, md: readBody(r.body).md ?? "", guesses: guesses ? guesses.split(",") : undefined, fields, photoUrl: fields.photo ? (photoUrl.get(fields.photo) ?? null) : undefined, photoFull: fields.photo ? (photoFull.get(fields.photo) ?? null) : undefined };
  });
  return (
    <>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6">
        <Inbox fromPlayers={<FromPlayers worldId={worldId} entries={fromPlayers} />} worldId={worldId} ideas={ideas} resolve={makeResolver(worldId, index)} targets={targets} sessions={sessions} aiPhoto={aiPhoto} />
      </main>
    </>
  );
}
