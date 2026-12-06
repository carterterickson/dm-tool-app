import "server-only";
import type { CombatState } from "@/features/combat/combat";
import { entityIndex, readBody } from "@/features/lore/data";
import { campaignStory, getSession, sessionEvents } from "@/features/sessions/data";
import { requireUser } from "@/features/worlds/data";
import { buildProposals, improvisedIn, readDebrief } from "./debrief";
import type { CardSource, Schedule } from "./trainer";
import { tokenArt } from "@/features/assets/data";

/** Everything the debrief screen needs, with proposals built from the table log. */
export async function debriefData(worldId: string, sessionId: string) {
  const { supabase } = await requireUser();
  const [session, events, index, combats] = await Promise.all([
    getSession(sessionId),
    sessionEvents(sessionId),
    entityIndex(worldId),
    supabase.from("combats").select("state").eq("session_id", sessionId),
  ]);
  if (!session) return null;
  const story = await campaignStory(session.campaign_id);
  const combatants = (combats.data ?? []).flatMap((c) => ((c.state as unknown as CombatState)?.combatants ?? []).map((x) => ({ name: x.name, side: x.side, entityId: x.entityId })));
  const proposals = buildProposals({ events, combatants, index, locationId: session.location_id });
  return {
    session,
    events,
    index,
    story,
    proposals,
    improvised: improvisedIn(index, session.number),
    debrief: readDebrief(session.debrief),
    pcs: story.filter((r) => r.type === "pc" && !["retired", "dead"].includes(r.status)),
  };
}

/** Played sessions of a campaign, newest first, with recaps (chronicle, digest, remember hub). */
export async function playedSessions(campaignId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("sessions")
    .select("id, number, title, status, play_date, in_world_date, recap, debrief, debriefed_at, recap_shared_at, location_id")
    .eq("campaign_id", campaignId)
    .order("number", { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

export async function sessionAppearances(sessionIds: string[]) {
  if (!sessionIds.length) return [];
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("appearances")
    .select("entity_id, session_id, role, note")
    .in("session_id", sessionIds);
  if (error) throw new Error(error.message);
  return data;
}

export async function eventsFor(sessionIds: string[]) {
  if (!sessionIds.length) return [];
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("session_events")
    .select("id, session_id, kind, text, entity_id, created_at")
    .in("session_id", sessionIds)
    .order("created_at");
  if (error) throw new Error(error.message);
  return data;
}

export async function sessionCombats(sessionId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("combats").select("id, name, state, active, created_at").eq("session_id", sessionId).order("created_at");
  return (data ?? []).map((c) => ({ ...c, state: c.state as unknown as CombatState }));
}

/** Appearance history for one entity (T-06.02.03), newest session first. */
export async function entityAppearances(entityId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("appearances")
    .select("role, note, session:sessions(id, number, title, campaign_id)")
    .eq("entity_id", entityId);
  return (data ?? []).sort((a, b) => (b.session?.number ?? 0) - (a.session?.number ?? 0));
}

const CARD_TYPES = ["npc", "faction", "location", "item", "secret", "thread", "pc"];

/** Card sources for the memory trainer: world lore plus this campaign's story, DM fields merged. */
export async function trainerData(worldId: string, campaignId: string) {
  const { supabase } = await requireUser();
  const [ents, sched, next] = await Promise.all([
    supabase
      .from("entities")
      .select("id, name, type, status, summary, fields, campaign_id, entity_secrets(body)")
      .eq("world_id", worldId)
      .in("type", CARD_TYPES)
      .is("archived_at", null)
      .or(`campaign_id.is.null,campaign_id.eq.${campaignId}`)
      .limit(3000),
    supabase.from("review_cards").select("entity_id, card_key, ease, interval_days, reps, lapses, due_at, last_rating").eq("world_id", worldId),
    supabase
      .from("sessions")
      .select("prep, number")
      .eq("campaign_id", campaignId)
      .neq("status", "played")
      .order("number")
      .limit(1)
      .maybeSingle(),
  ]);
  if (ents.error) throw new Error(ents.error.message);
  const faces = new Map((await tokenArt(worldId).catch(() => [])).filter((a) => a.role === "portrait" && a.entityId).map((a) => [a.entityId!, a.src]));
  const sources: CardSource[] = (ents.data ?? []).map((r) => {
    const secret = Array.isArray(r.entity_secrets) ? r.entity_secrets[0] : r.entity_secrets;
    return {
      id: r.id,
      name: r.name,
      type: r.type,
      status: r.status,
      summary: r.summary,
      fields: { ...((r.fields ?? {}) as Record<string, string>), ...(readBody(secret?.body).fields ?? {}) },
      ...(r.type === "npc" && faces.has(r.id) ? { portrait: faces.get(r.id) } : {}),
    };
  });
  const prepText = JSON.stringify(next.data?.prep ?? {});
  const boost = new Set([...prepText.matchAll(/\(([0-9a-f-]{36})\)/g)].map((m) => m[1]));
  return { sources, schedules: (sched.data ?? []) as Schedule[], boost, nextNumber: next.data?.number ?? null };
}
