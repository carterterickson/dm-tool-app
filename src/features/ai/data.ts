import "server-only";
import { readBody } from "@/features/lore/data";
import { requireUser } from "@/features/worlds/data";
import { visibleReminders } from "./reminders-pick";
import { campaignBrief, type BriefLevel } from "./brief";
import type { SourceEntity, SourceEvent, SourceSession } from "./retrieve";

/** The campaign, if the signed-in user is its DM (owns the world). AI is DM-only. */
export async function dmCampaign(campaignId: string) {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("campaigns")
    .select("id, name, world:worlds!inner(id, name, owner_id)")
    .eq("id", campaignId)
    .maybeSingle();
  if (!data || data.world.owner_id !== user.id) return null;
  return { id: data.id, name: data.name, worldId: data.world.id, worldName: data.world.name };
}

function fieldsOf(v: unknown): Record<string, string> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string"));
}

/** Everything the campaign knows: the world's entries (with DM notes), session recaps and logs. */
export async function campaignSources(worldId: string, campaignId: string) {
  const { supabase } = await requireUser();
  const [ents, secrets, sessions] = await Promise.all([
    supabase
      .from("entities")
      .select("id, name, type, aliases, tags, summary, status, fields, body, visibility, campaign_id")
      .eq("world_id", worldId)
      .is("archived_at", null)
      .limit(5000),
    supabase.from("entity_secrets").select("entity_id, body").eq("world_id", worldId).limit(5000),
    supabase
      .from("sessions")
      .select("id, number, title, recap, in_world_date, play_date, status")
      .eq("campaign_id", campaignId)
      .order("number", { ascending: false })
      .limit(500),
  ]);
  if (ents.error) throw new Error(ents.error.message);
  const ids = (sessions.data ?? []).map((s) => s.id);
  const events = ids.length
    ? await supabase.from("session_events").select("id, session_id, kind, text, entity_id").in("session_id", ids).neq("kind", "roll").limit(10000)
    : { data: [] as SourceEvent[] };
  const secretBy = new Map((secrets.data ?? []).map((s) => [s.entity_id, readBody(s.body)]));

  const entities: SourceEntity[] = ents.data
    .filter((e) => !e.campaign_id || e.campaign_id === campaignId)
    .map((e) => {
      const open = readBody(e.body);
      const dm = secretBy.get(e.id);
      const secretFields = Object.entries(dm?.fields ?? {}).filter(([, v]) => v.trim()).map(([k, v]) => `${k}: ${v}`);
      return {
        id: e.id,
        name: e.name,
        type: e.type,
        aliases: e.aliases ?? [],
        tags: e.tags ?? [],
        summary: e.summary ?? "",
        status: e.status ?? "",
        fields: { ...fieldsOf(e.fields), ...(open.fields ?? {}) },
        md: open.md ?? "",
        secret: [dm?.md ?? "", ...secretFields].filter(Boolean).join("\n"),
        dmFields: dm?.fields ?? {},
        visibility: e.visibility,
      };
    });
  const sess: SourceSession[] = (sessions.data ?? []).map((s) => ({
    id: s.id,
    number: s.number,
    title: s.title,
    recap: s.recap,
    in_world_date: s.in_world_date,
    play_date: s.play_date,
  }));
  return { entities, sessions: sess, events: (events.data ?? []) as SourceEvent[] };
}

/** The world and its live campaigns, if the signed-in user owns it. */
export async function dmWorld(worldId: string) {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("worlds")
    .select("id, name, owner_id, campaigns(id, name, archived_at)")
    .eq("id", worldId)
    .maybeSingle();
  if (!data || data.owner_id !== user.id) return null;
  return { id: data.id, name: data.name, campaigns: data.campaigns.filter((c) => !c.archived_at).map((c) => ({ id: c.id, name: c.name })) };
}

export type StoredReminder = { id: string; session_id: string | null; text: string; why: string; sources: { kind: string; id: string; label: string; href: string }[]; status: string };

/** Reminders to show on a session's prep (F-11.04): its open ones, plus ones snoozed earlier. */
export async function sessionReminders(campaignId: string, sessionId: string, earlierSessionIds: string[]): Promise<StoredReminder[]> {
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("ai_reminders")
    .select("id, session_id, text, why, sources, status")
    .eq("campaign_id", campaignId)
    .in("status", ["open", "snoozed"])
    .order("created_at", { ascending: true })
    .limit(100);
  return visibleReminders((data ?? []) as StoredReminder[], sessionId, new Set(earlierSessionIds));
}

/**
 * The campaign brief for one campaign (brief.ts), from the sources a feature already loaded.
 * Reads only the campaign row on top of them.
 */
export async function briefFor(
  world: { name: string },
  campaignId: string,
  sources: { entities: SourceEntity[]; sessions: SourceSession[] },
  level: BriefLevel = "full",
): Promise<string> {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("campaigns").select("name, summary, current_place_id").eq("id", campaignId).maybeSingle();
  return campaignBrief(
    {
      world,
      campaign: { name: data?.name ?? "", summary: data?.summary ?? "", currentPlaceId: data?.current_place_id ?? null },
      entities: sources.entities,
      sessions: sources.sessions,
    },
    level,
  );
}

/**
 * A lite brief for pages that live outside a world (the Library's homebrew and monster tools):
 * the DM's default world and its first live campaign, so names, tone and game system still fit.
 * Empty when the DM has no world yet.
 */
export async function defaultBrief(): Promise<string> {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("default_world_id").eq("id", user.id).maybeSingle();
  let worldId = profile?.default_world_id ?? null;
  if (!worldId) {
    const { data: w } = await supabase.from("worlds").select("id").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    worldId = w?.id ?? null;
  }
  if (!worldId) return "";
  const world = await dmWorld(worldId);
  const campaignId = world?.campaigns[0]?.id;
  if (!world || !campaignId) return "";
  const sources = await campaignSources(world.id, campaignId);
  return briefFor(world, campaignId, sources, "lite");
}
