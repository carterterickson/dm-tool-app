import "server-only";
import { listEntities } from "@/features/lore/data";
import { SECTION_TYPES } from "./data-types";
import { requireUser } from "@/features/worlds/data";
import { mentionedIn, type Link } from "./health";
import type { TimelineSession } from "./timeline";
import type { WbRow } from "./ui";

const strings = (v: unknown): Record<string, string> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === "string"));
};

export async function worldbuildingRows(worldId: string, section: string): Promise<WbRow[]> {
  const types = SECTION_TYPES[section] ?? [];
  // An empty list means every type (the world health page).
  const rows = await listEntities(worldId, types.length ? { types } : {});
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    type: r.type,
    summary: r.summary,
    status: r.status,
    tags: r.tags,
    aliases: r.aliases,
    fields: strings(r.fields),
    campaign_id: r.campaign_id,
  }));
}

/** Sessions of the world's campaigns with an in-world date, for the calendar and timeline. */
export async function worldSessions(campaignIds: string[]): Promise<TimelineSession[]> {
  if (!campaignIds.length) return [];
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("sessions")
    .select("id, number, title, in_world_date, campaign_id")
    .in("campaign_id", campaignIds)
    .order("number");
  if (error) throw new Error(error.message);
  return data;
}

/** Every @-link in the world (source and target only), for the orphan check. */
export async function worldLinks(worldId: string): Promise<Link[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("entity_links").select("source_id, target_id").eq("world_id", worldId).limit(20000);
  if (error) throw new Error(error.message);
  return data;
}

/** Entity ids mentioned in each campaign's next unplayed session's prep (T-02.11.01). */
export async function upcomingMentions(campaignIds: string[]): Promise<string[]> {
  if (!campaignIds.length) return [];
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("sessions")
    .select("campaign_id, number, prep")
    .in("campaign_id", campaignIds)
    .in("status", ["planned", "prepped", "live"])
    .order("number");
  if (error) throw new Error(error.message);
  const seen = new Set<string>();
  const ids = new Set<string>();
  for (const s of data) {
    if (seen.has(s.campaign_id)) continue;
    seen.add(s.campaign_id);
    for (const id of mentionedIn(s.prep)) ids.add(id);
  }
  return [...ids];
}
