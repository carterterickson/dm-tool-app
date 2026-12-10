import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { playHref } from "./wiki";

/**
 * "Game on" across the top of every player page while the DM runs a scene or a fight (first-time
 * review, choice 8 A): Live left the phone tabs, so this is how a player finds the table.
 * Read when the page loads; the Live page itself follows the table as it changes.
 */
export async function GameOn({ campaignId }: { campaignId: string }) {
  const live = await isGameOn(campaignId).catch(() => false);
  if (!live) return null;
  return (
    <Link
      href={playHref(campaignId, "/live")}
      className="flex items-center justify-center gap-2 bg-good px-4 py-2 text-sm font-semibold text-surface hover:opacity-90"
    >
      <span aria-hidden className="size-2 rounded-full bg-surface motion-safe:animate-pulse" />
      Game on · Join the table →
    </Link>
  );
}

async function isGameOn(campaignId: string): Promise<boolean> {
  const supabase = await createClient();
  // A session the DM started (Run → Start session) and hasn't ended. The table's last scene stays
  // saved after a game, so it can't say whether one is running.
  const { data } = await supabase.rpc("player_sessions", { p_campaign: campaignId });
  return (data ?? []).some((s) => s.status === "live");
}
