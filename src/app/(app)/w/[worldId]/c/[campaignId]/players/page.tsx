import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import * as actions from "@/features/players/actions";
import { dmPlayersPage } from "@/features/players/data";
import { card } from "@/components/ui/styles";
import { PlayersAdmin } from "@/features/players/players-admin";
import { pendingCount } from "@/features/proposals/data";
import { getWorld } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { LocalDevNotice } from "@/components/ui/local-dev-notice";

export const metadata: Metadata = { title: pageTitle("Players") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/players">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Players {...props} />
    </Suspense>
  );
}

async function Players({ params }: Props) {
  const { worldId, campaignId } = await params;
  const world = await getWorld(worldId);
  if (!world?.campaigns.some((c) => c.id === campaignId)) notFound();
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? ""}`;
  const [data, waiting] = await Promise.all([dmPlayersPage(campaignId), pendingCount(campaignId).catch(() => 0)]);
  return (
    <>
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
        <PlayersAdmin
          worldId={worldId}
          campaignId={campaignId}
          origin={origin}
          data={data}
          liveHref={`/w/${worldId}/c/${campaignId}/players/live`}
          notice={<LocalDevNotice what="Inviting players" />}
          actions={{
            createInvite: actions.createInvite,
            revokeInvite: actions.revokeInvite,
            linkPc: actions.linkPc,
            removePlayer: actions.removePlayer,
            sendNudge: actions.sendNudge,
            saveDmNote: actions.saveDmNote,
            setSyncStats: actions.setSyncStats,
            setReveal: actions.setReveal,
          }}
        >
          {/* Handouts and maps are shared from where they live (choice 10); Players keeps people. */}
          <section aria-label="Share with players" className="grid gap-4 sm:grid-cols-3">
            <Link href={`/w/${worldId}/handouts?campaign=${campaignId}#share`} className={`${card} flex flex-col gap-0.5 py-3 hover:border-accent`}>
              <span className="font-semibold">Handouts</span>
              <span className="text-sm text-muted">Show a letter or picture to the party or one player</span>
            </Link>
            <Link href={`/w/${worldId}/maps?campaign=${campaignId}#share`} className={`${card} flex flex-col gap-0.5 py-3 hover:border-accent`}>
              <span className="font-semibold">Maps</span>
              <span className="text-sm text-muted">Choose which world maps players can browse</span>
            </Link>
            <Link href={`/w/${worldId}/c/${campaignId}/approvals`} className={`${card} flex flex-col gap-0.5 py-3 hover:border-accent`}>
              <span className="flex items-center gap-2 font-semibold">
                Lore pitches
                {waiting > 0 && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent">{waiting} waiting</span>}
              </span>
              <span className="text-sm text-muted">{waiting > 0 ? "Players suggested new lore" : "Nothing is waiting for you"}</span>
            </Link>
          </section>
        </PlayersAdmin>
      </main>
    </>
  );
}
