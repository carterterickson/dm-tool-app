import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { button } from "@/components/ui/styles";
import { createSession } from "@/features/sessions/actions";
import { listSessions } from "@/features/sessions/data";
import { DEFAULT_SECTIONS } from "@/features/sessions/prep";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Prep") };

type Props = PageProps<"/w/[worldId]/c/[campaignId]/prep">;

/**
 * The Prep tab: opens the next unplayed session's prep sheet. With none planned it stays here
 * and offers to plan one, instead of quietly opening Home (first-time review, fix 3).
 */
export default function PrepPage(props: Props) {
  return (
    <Prep {...props} />
  );
}

async function Prep({ params }: Props) {
  const { worldId, campaignId } = await params;
  const base = `/w/${worldId}/c/${campaignId}`;
  const sessions = await listSessions(campaignId);
  const next = [...sessions].reverse().find((s) => s.status !== "played");
  if (next) redirect(`${base}/s/${next.id}`);
  const number = sessions.length + 1;
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-semibold tracking-tight">Prep</h1>
      <p className="text-muted">Get the next session ready in {DEFAULT_SECTIONS.length} short steps.</p>
      <EmptyState
        icon="calendar"
        title="No session planned yet"
        hint={`Plan session ${number} and Prep walks you through it: look back, the PCs, the world turn, tonight's blocks and a strong start.`}
        action={
          <form action={createSession} className="flex justify-center">
            <input type="hidden" name="campaignId" value={campaignId} />
            <button name="then" value="prep" className={button}>
              Plan session {number}
            </button>
          </form>
        }
      />
    </main>
  );
}
