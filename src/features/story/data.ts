import "server-only";
import { readBody } from "@/features/lore/data";
import type { StoryRow } from "@/features/sessions/prep";
import { requireUser } from "@/features/worlds/data";
import type { SpotlightEvent } from "./living";

/** World-scoped types the living story reads alongside campaign rows. */
const WORLD_TYPES = ["faction", "location", "npc", "puzzle"];

export type LivingData = { rows: StoryRow[]; currentSession: number; liveSessionId: string | null; sessions: number[] };

/** Every story row of a campaign plus world factions, places, NPCs and puzzles, DM fields merged in. */
export async function livingStory(worldId: string, campaignId: string): Promise<LivingData> {
  const { supabase } = await requireUser();
  const cols = "id, name, type, status, summary, fields, campaign_id, entity_secrets(body)";
  const [campaign, world, sessions] = await Promise.all([
    supabase.from("entities").select(cols).eq("campaign_id", campaignId).is("archived_at", null).order("name").limit(2000),
    supabase.from("entities").select(cols).eq("world_id", worldId).is("campaign_id", null).in("type", WORLD_TYPES).is("archived_at", null).order("name").limit(2000),
    supabase.from("sessions").select("id, number, status").eq("campaign_id", campaignId).order("number"),
  ]);
  for (const r of [campaign, world, sessions]) if (r.error) throw new Error(r.error.message);
  const rows = [...(campaign.data ?? []), ...(world.data ?? [])].map((r) => {
    const secret = Array.isArray(r.entity_secrets) ? r.entity_secrets[0] : r.entity_secrets;
    return {
      id: r.id,
      name: r.name,
      type: r.type,
      status: r.status,
      summary: r.summary,
      fields: { ...((r.fields ?? {}) as Record<string, string>), ...(readBody(secret?.body).fields ?? {}) },
    };
  });
  const list = sessions.data ?? [];
  const live = list.find((s) => s.status === "live");
  const next = list.find((s) => s.status !== "played");
  return {
    rows,
    currentSession: live?.number ?? next?.number ?? (list.at(-1)?.number ?? 0) + 1,
    liveSessionId: live?.id ?? null,
    sessions: list.filter((s) => s.status === "played" || s.status === "live").map((s) => s.number),
  };
}

/** Table moments logged against PCs (cockpit "moment", reveals, rolls…) for the spotlight chart. */
export async function spotlightEvents(campaignId: string, pcIds: string[]): Promise<SpotlightEvent[]> {
  if (pcIds.length === 0) return [];
  const { supabase } = await requireUser();
  // Both reads at once: one round trip instead of two.
  const [{ data, error }, debrief] = await Promise.all([
    supabase
      .from("session_events")
      .select("entity_id, kind, session:sessions(number)")
      .eq("campaign_id", campaignId)
      .in("entity_id", pcIds)
      .limit(5000),
    debriefSpotlight(campaignId, new Set(pcIds)),
  ]);
  if (error) throw new Error(error.message);
  const logged = (data ?? []).flatMap((e) => {
    const s = Array.isArray(e.session) ? e.session[0] : e.session;
    return s ? [{ entity_id: e.entity_id, kind: e.kind, session: s.number }] : [];
  });
  return [...logged, ...debrief];
}

/**
 * Spotlight ticks from the M2 debrief (sessions.debrief.spotlight = { pcId: true }).
 * Read loosely with select("*") so this works before and after the M2 migration.
 */
async function debriefSpotlight(campaignId: string, pcs: Set<string>): Promise<SpotlightEvent[]> {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("sessions").select("*").eq("campaign_id", campaignId);
  return (data ?? []).flatMap((s) => {
    const d = (s as Record<string, unknown>).debrief as { spotlight?: Record<string, unknown> } | null | undefined;
    const ticks = d && typeof d === "object" && d.spotlight && typeof d.spotlight === "object" ? d.spotlight : {};
    return Object.entries(ticks)
      .filter(([pc, on]) => on && pcs.has(pc))
      .map(([pc]) => ({ entity_id: pc, kind: "debrief", session: s.number }));
  });
}

/** Entities linked to each PC (PC-to-world links, T-03.02.05): backlinks from @-mentions and pc_link fields. */
export async function pcLinks(pcIds: string[]) {
  if (pcIds.length === 0) return {} as Record<string, { id: string; name: string; type: string }[]>;
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("entity_links")
    .select("target_id, source:entities!entity_links_source_id_fkey(id, name, type)")
    .in("target_id", pcIds)
    .limit(2000);
  if (error) throw new Error(error.message);
  const out: Record<string, { id: string; name: string; type: string }[]> = {};
  for (const l of data ?? []) {
    const s = Array.isArray(l.source) ? l.source[0] : l.source;
    if (s && !(out[l.target_id] ?? []).some((x) => x.id === s.id)) (out[l.target_id] ??= []).push(s);
  }
  return out;
}

/** The world calendar's fields (first calendar entry) and the campaign's sessions, for the campaign date. */
export async function campaignClock(worldId: string, campaignId: string) {
  const { supabase } = await requireUser();
  const [cal, sessions] = await Promise.all([
    supabase.from("entities").select("fields").eq("world_id", worldId).eq("type", "calendar").is("archived_at", null).order("created_at").limit(1).maybeSingle(),
    supabase.from("sessions").select("id, number, status, in_world_date").eq("campaign_id", campaignId).order("number"),
  ]);
  if (sessions.error) throw new Error(sessions.error.message);
  return { calendar: (cal.data?.fields ?? null) as Record<string, string> | null, sessions: sessions.data ?? [] };
}
