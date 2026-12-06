import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { button, buttonQuiet } from "@/components/ui/styles";
import { createSession } from "@/features/sessions/actions";
import { listSessions } from "@/features/sessions/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Run") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/run">;

/**
 * "Run" in the nav: the live session's cockpit, else the next unplayed one, else the latest.
 * A campaign with no sessions stays here and offers to start one, instead of dropping the DM
 * on Campaign home with no word why (note #255).
 */
export default function RunPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Opening the cockpit…" />}>
      <Run {...props} />
    </Suspense>
  );
}

async function Run({ params }: Props) {
  const { worldId, campaignId } = await params;
  const sessions = await listSessions(campaignId);
  const pick = sessions.find((s) => s.status === "live") ?? [...sessions].reverse().find((s) => s.status !== "played") ?? sessions[0];
  if (pick) redirect(`/w/${worldId}/c/${campaignId}/s/${pick.id}/run`);
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-semibold tracking-tight">Run</h1>
      <EmptyState
        icon="calendar"
        title="No session to run yet"
        hint="Run opens a session's cockpit: timer, scenes, notes and NPCs. This campaign doesn't have one yet."
        action={
          <form action={createSession} className="flex flex-wrap justify-center gap-2">
            <input type="hidden" name="campaignId" value={campaignId} />
            <button name="then" value="run" className={button}>
              Start session 1 now
            </button>
            <button name="then" value="prep" className={buttonQuiet}>
              Plan session 1 first
            </button>
          </form>
        }
      />
    </main>
  );
}
