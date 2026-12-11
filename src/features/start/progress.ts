import "server-only";
import { inviteState } from "@/features/players/wiki";
import { requireUser } from "@/features/worlds/data";
import { GUIDE_TYPE } from "@/features/zero/zero";
import { defaultCampaignName, isMeetingTitle, readPath, startSteps, tableDone, type StartStep } from "./start";

/** A campaign's start steps, for Home's Next up before any session exists (first-time review, choice 1 A). */
export async function startProgress(c: { id: string; name: string; summary?: string | null }, worldName: string, sessions: { title: string | null }[]): Promise<StartStep[]> {
  const { supabase } = await requireUser();
  const [guide, invites] = await Promise.all([
    supabase.from("entities").select("fields").eq("campaign_id", c.id).eq("type", GUIDE_TYPE).is("archived_at", null).order("created_at").limit(1).maybeSingle(),
    supabase.from("campaign_invites").select("token, revoked_at, expires_at, uses, max_uses").eq("campaign_id", c.id),
  ]);
  const fields = (guide.data?.fields ?? {}) as Record<string, string>;
  return startSteps({
    path: readPath(fields.start_path) ?? "table",
    invites: (invites.data ?? []).filter((i) => inviteState(i) === "active").length,
    pitch: c.summary ?? "",
    hasFirstSession: sessions.some((s) => !isMeetingTitle(s.title)),
    hasMeeting: sessions.some((s) => isMeetingTitle(s.title)),
    named: c.name.trim() !== defaultCampaignName(worldName),
    table: tableDone(fields),
  });
}
