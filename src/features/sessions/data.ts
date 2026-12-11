import "server-only";
import { readBody } from "@/features/lore/data";
import { requireUser } from "@/features/worlds/data";
import type { StoryRow } from "./prep";

export async function listSessions(campaignId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("sessions")
    .select("id, number, title, status, play_date, in_world_date, recap, updated_at")
    .eq("campaign_id", campaignId)
    .order("number", { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

export async function getSession(id: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("sessions").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Threads, secrets, clues, conclusions and PCs of a campaign, with DM-only fields merged in. */
export async function campaignStory(campaignId: string): Promise<StoryRow[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("entities")
    .select("id, name, type, status, summary, fields, entity_secrets(body)")
    .eq("campaign_id", campaignId)
    .in("type", ["thread", "secret", "clue", "pc", "pc_arc", "consequence", "conclusion"])
    .is("archived_at", null)
    .order("name");
  if (error) throw new Error(error.message);
  return data.map((r) => {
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
}

export async function sessionEvents(sessionId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("session_events")
    .select("id, kind, text, entity_id, data, created_at")
    .eq("session_id", sessionId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data;
}

export async function activeCombat(sessionId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("combats")
    .select("id, name, state, active")
    .eq("session_id", sessionId)
    .eq("active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}
