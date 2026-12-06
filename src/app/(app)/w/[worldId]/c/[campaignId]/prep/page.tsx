import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { listSessions } from "@/features/sessions/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Prep") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/prep">;

/**
 * The Prep tab: opens the next unplayed session's prep sheet. With none planned, Home,
 * where the next session gets made (navigation audit, Dec 4, choice 1).
 */
export default function PrepPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Opening prep…" />}>
      <ToNextSession {...props} />
    </Suspense>
  );
}

async function ToNextSession({ params }: Props): Promise<never> {
  const { worldId, campaignId } = await params;
  const base = `/w/${worldId}/c/${campaignId}`;
  const sessions = await listSessions(campaignId);
  const next = [...sessions].reverse().find((s) => s.status !== "played");
  redirect(next ? `${base}/s/${next.id}` : base);
}
