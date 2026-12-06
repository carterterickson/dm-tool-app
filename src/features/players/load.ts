import "server-only";
import { notFound } from "next/navigation";
import { playedSessions, playerCampaign, wiki } from "./data";

/** Campaign + wiki rows for a player page, or a 404 for people outside the campaign. */
export async function loadPlay(campaignId: string) {
  const campaign = await playerCampaign(campaignId).catch(() => null);
  if (!campaign) notFound();
  const rows = await wiki(campaignId).catch(() => null);
  if (!rows) notFound();
  return { campaign, rows };
}

/** When the last played session ended: the cut-off for "recently learned". */
export async function lastPlayed(campaignId: string) {
  const sessions = await playedSessions(campaignId).catch(() => []);
  const played = sessions.filter((s) => s.status === "played");
  const last = played[0] ?? null;
  const before = played[1] ?? null;
  return { last, since: before?.play_date ?? last?.play_date ?? null };
}
