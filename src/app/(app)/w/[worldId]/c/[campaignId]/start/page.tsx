import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { inviteState } from "@/features/players/wiki";
import { planMeeting, prepFirstSession, saveStartText, setStartPath, startInvite } from "@/features/start/actions";
import { StartFlow } from "@/features/start/start-flow";
import { LeaveLink } from "@/features/start/leave-link";
import { defaultCampaignName, readPath } from "@/features/start/start";
import { getWorld, requireUser } from "@/features/worlds/data";
import { GUIDE_TYPE } from "@/features/zero/zero";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Start a campaign") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/start">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Start {...props} />
    </Suspense>
  );
}

async function Start({ params }: Props) {
  const { worldId, campaignId } = await params;
  const [world, { supabase }, h] = await Promise.all([getWorld(worldId), requireUser(), headers()]);
  const campaign = world?.campaigns.find((c) => c.id === campaignId);
  if (!world || !campaign) notFound();
  const [guide, invites, sessions] = await Promise.all([
    supabase.from("entities").select("fields, entity_secrets(body)").eq("campaign_id", campaignId).eq("type", GUIDE_TYPE).is("archived_at", null).order("created_at").limit(1).maybeSingle(),
    supabase.from("campaign_invites").select("token, revoked_at, expires_at, uses, max_uses").eq("campaign_id", campaignId).order("created_at", { ascending: false }),
    supabase.from("sessions").select("id, number, title").eq("campaign_id", campaignId).order("number"),
  ]);
  const fields = (guide.data?.fields ?? {}) as Record<string, string>;
  const secretRow = guide.data?.entity_secrets;
  const secret = ((Array.isArray(secretRow) ? secretRow[0] : secretRow)?.body ?? {}) as { fields?: Record<string, string> };
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? ""}`;
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <Link href={`/w/${worldId}/c/${campaignId}`} className="text-sm text-muted hover:underline">
            {campaign.name}
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Start the campaign</h1>
          <p className="text-sm text-muted">Everything here saves as you go. Leave any time and come back from Home → Campaign start.</p>
        </div>
        <LeaveLink href={`/w/${worldId}/c/${campaignId}`} label="Leave for now, go to the campaign's Home" />
      </div>
      <StartFlow
        data={{
          worldId,
          campaignId,
          campaignName: campaign.name,
          defaultName: defaultCampaignName(world.name),
          startSituation: secret.fields?.start_situation ?? "",
          path: readPath(fields.start_path) ?? "table",
          pitch: campaign.summary ?? "",
          guide: fields,
          invites: (invites.data ?? []).filter((i) => inviteState(i) === "active").map((i) => `${origin}/join/${i.token}`),
          sessions: (sessions.data ?? []).map((s) => ({ id: s.id, number: s.number, title: s.title ?? "" })),
        }}
        actions={{ setStartPath, saveStartText, prepFirstSession, planMeeting, startInvite }}
      />
    </main>
  );
}
