import { Suspense } from "react";
import { getSession } from "@/features/sessions/data";
import { SessionArea } from "@/features/shell/area-override";

/**
 * A session's pages light Prep before it's played and Remember after, so Prep, Debrief,
 * Log and Recap all agree (navigation audit, Dec 4, choice 5).
 */
export default function SessionLayout({ children, params }: LayoutProps<"/w/[worldId]/c/[campaignId]/s/[sessionId]">) {
  return (
    <>
      <Suspense fallback={null}>
        <Area params={params} />
      </Suspense>
      {children}
    </>
  );
}

async function Area({ params }: { params: LayoutProps<"/w/[worldId]/c/[campaignId]/s/[sessionId]">["params"] }) {
  const { worldId, campaignId, sessionId } = await params;
  const session = await getSession(sessionId).catch(() => null);
  if (!session) return null;
  return <SessionArea base={`/w/${worldId}/c/${campaignId}`} played={session.status === "played"} />;
}
