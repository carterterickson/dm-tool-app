"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { readPrep, threadStatus } from "@/features/sessions/prep";
import type { Json, ReviewRating } from "@/lib/supabase/types";
import { parseQuickConsequence } from "./consequences";
import { debriefData } from "./data";
import { approvedAppearances, mergeSeeds, readDebrief, type Debrief } from "./debrief";
import { draftRecap, recapNotice } from "./recap";
import { rate } from "./trainer";

const uuid = z.uuid();

async function sessionPath(sessionId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("sessions").select("id, number, campaign_id, campaigns(world_id)").eq("id", sessionId).single();
  if (!data) throw new Error("Session not found");
  const worldId = (data.campaigns as unknown as { world_id: string }).world_id;
  return { ...data, worldId, base: `/w/${worldId}/c/${data.campaign_id}` };
}

/** Autosave the debrief draft (T-06.01.02). */
export async function saveDebrief(sessionId: string, debrief: Debrief) {
  const id = uuid.parse(sessionId);
  const clean = readDebrief(debrief);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("sessions").update({ debrief: clean as unknown as NonNullable<Json> }).eq("id", id);
  if (error) throw new Error(error.message);
  return { savedAt: new Date().toISOString() };
}

/**
 * Finish the debrief: write appearances, keep or archive improvised entities, move the
 * party, send seeds to the next prep, draft the recap if empty. Then open the recap.
 */
export async function finishDebrief(sessionId: string, debrief: Debrief) {
  const { base, id } = await applyDebrief(sessionId, debrief);
  redirect(`${base}/s/${id}/recap`);
}

/** finishDebrief without the redirect; the After-the-session flow calls it from its last step. */
export async function applyDebrief(sessionId: string, debrief: Debrief) {
  const id = uuid.parse(sessionId);
  await saveDebrief(id, debrief);
  const s = await sessionPath(id);
  const data = await debriefData(s.worldId, id);
  if (!data) throw new Error("Session not found");
  const d = data.debrief;
  const { supabase } = await requireUser();

  // Appearances: this session's rows are replaced by what was approved.
  const rows = approvedAppearances(data.proposals, d).map((r) => ({ ...r, session_id: id, campaign_id: s.campaign_id }));
  const del = await supabase.from("appearances").delete().eq("session_id", id);
  if (del.error) throw new Error(del.error.message);
  if (rows.length) {
    const ins = await supabase.from("appearances").insert(rows);
    if (ins.error) throw new Error(ins.error.message);
  }

  // Improvised entities (T-06.01.03): keep drops the "improvised" inbox tag, discard archives.
  for (const e of data.improvised) {
    const choice = d.improvised[e.id] ?? "keep";
    if (choice === "discard") await supabase.from("entities").update({ archived_at: new Date().toISOString() }).eq("id", e.id);
    else await supabase.from("entities").update({ tags: (e.tags ?? []).filter((t) => t !== "improvised") }).eq("id", e.id);
  }

  // Recap draft (T-06.03.02) if none yet.
  const byId = new Map(data.index.map((e) => [e.id, e]));
  const approved = rows.map((r) => ({ ...r, ent: byId.get(r.entity_id)! })).filter((r) => r.ent);
  const ref = (eid: string | null) => (eid && byId.get(eid) ? { id: eid, name: byId.get(eid)!.name } : null);
  const recap =
    data.session.recap.trim() ||
    draftRecap({
      startLocation: ref(data.session.location_id),
      endLocation: ref(d.end_location_id ?? data.session.location_id),
      endDate: d.end_date || data.session.in_world_date,
      events: data.events,
      met: approved.filter((r) => r.role === "met" && r.ent.type === "npc").map((r) => ({ id: r.entity_id, name: r.ent.name })),
      fought: approved.filter((r) => r.role === "fought").map((r) => ({ id: r.entity_id, name: r.ent.name })),
      revealed: approved.filter((r) => r.role === "revealed").map((r) => ({ id: r.entity_id, name: r.ent.name })),
      hotThreads: threadStatus(data.story, data.session.number).filter((t) => t.status === "hot"),
      worldChanges: d.world_changes,
    });

  const upd = await supabase
    .from("sessions")
    .update({
      status: "played",
      ended_at: data.session.ended_at ?? new Date().toISOString(),
      debriefed_at: new Date().toISOString(),
      recap,
      ...(d.end_location_id ? { location_id: d.end_location_id } : {}),
      ...(d.end_date ? { in_world_date: d.end_date } : {}),
    })
    .eq("id", id);
  if (upd.error) throw new Error(upd.error.message);

  // Next session gets the seeds, the new location and date (T-06.01.06, T-06.01.07).
  const { data: next } = await supabase
    .from("sessions")
    .select("id, prep, status")
    .eq("campaign_id", s.campaign_id)
    .gt("number", s.number)
    .order("number")
    .limit(1)
    .maybeSingle();
  const carry = {
    location_id: d.end_location_id ?? data.session.location_id,
    in_world_date: d.end_date || data.session.in_world_date,
  };
  if (next) {
    const patch: { prep: NonNullable<Json>; location_id?: string | null; in_world_date?: string } = {
      // Only the checklist changes; blocks, taps and the rest of next session's prep stay.
      prep: { ...((next.prep ?? {}) as Record<string, unknown>), sections: mergeSeeds(readPrep(next.prep), d.seeds, s.number).sections } as unknown as NonNullable<Json>,
    };
    if (next.status === "planned") Object.assign(patch, carry);
    await supabase.from("sessions").update(patch).eq("id", next.id);
  } else {
    await supabase.from("sessions").insert({
      campaign_id: s.campaign_id,
      number: s.number + 1,
      ...carry,
      prep: mergeSeeds(readPrep(null), d.seeds, s.number) as unknown as NonNullable<Json>,
    });
  }

  revalidatePath(`/w/${s.worldId}`, "layout");
  return { base: s.base, id, worldId: s.worldId, campaignId: s.campaign_id, number: s.number };
}

/** Save the recap text (T-06.03.01). */
export async function saveRecap(sessionId: string, recap: string) {
  const id = uuid.parse(sessionId);
  const text = z.string().max(20000).parse(recap);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("sessions").update({ recap: text }).eq("id", id);
  if (error) throw new Error(error.message);
  return { savedAt: new Date().toISOString() };
}

/**
 * Record that the recap went out (T-06.03.04). Sharing also puts it in the player portal, and
 * the first time each player gets a notice on their home page and phone (T-10.03.03).
 */
export async function markRecapShared(sessionId: string) {
  const id = uuid.parse(sessionId);
  const { supabase } = await requireUser();
  const { data: s, error } = await supabase.from("sessions").select("campaign_id, number, title, recap_shared_at").eq("id", id).single();
  if (error || !s) throw new Error(error?.message ?? "Session not found");
  const first = !s.recap_shared_at;
  // Notify before marking shared: if the notice fails, the next share tries again.
  if (first) await notifyPlayers(supabase, s.campaign_id, recapNotice(s.number, s.title));
  const { error: upd } = await supabase.from("sessions").update({ recap_shared_at: new Date().toISOString() }).eq("id", id);
  if (upd) throw new Error(upd.message);
  return { ok: true, notified: first };
}

async function notifyPlayers(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], campaignId: string, text: string) {
  const { data: people, error } = await supabase.rpc("campaign_roster", { p_campaign: campaignId });
  if (error) throw new Error(error.message);
  const rows = (people ?? []).filter((p) => p.role === "player" || p.role === "viewer").map((p) => ({ campaign_id: campaignId, user_id: p.user_id, text }));
  if (!rows.length) return;
  const { error: ins } = await supabase.from("player_nudges").insert(rows);
  if (ins) throw new Error(ins.message);
}

/** Rate one memory card (T-06.06.03, T-06.06.04). */
export async function rateCard(input: { worldId: string; entityId: string; key: string; rating: ReviewRating }) {
  const worldId = uuid.parse(input.worldId);
  const entityId = uuid.parse(input.entityId);
  const key = z.string().regex(/^[a-z_]{1,30}$/).parse(input.key);
  const rating = z.enum(["knew", "fuzzy", "forgot"]).parse(input.rating);
  const { supabase } = await requireUser();
  const { data: cur } = await supabase
    .from("review_cards")
    .select("ease, interval_days, reps, lapses")
    .eq("entity_id", entityId)
    .eq("card_key", key)
    .maybeSingle();
  const next = rate(cur, rating);
  const { error } = await supabase.from("review_cards").upsert({ entity_id: entityId, card_key: key, world_id: worldId, ...next });
  if (error) throw new Error(error.message);
  return next;
}

/** Cockpit quick-add (T-03.06.02): "they burned the granary #fire". */
export async function quickConsequence(input: { sessionId: string; text: string }) {
  const id = uuid.parse(input.sessionId);
  const s = await sessionPath(id);
  const q = parseQuickConsequence(z.string().max(400).parse(input.text));
  if (!q.name) throw new Error("Say what happened");
  const { supabase } = await requireUser();
  const fields: Record<string, string> = { cause_session: String(s.number), trigger: "next session" };
  if (q.affects) fields.affects = q.affects;
  const { data, error } = await supabase
    .from("entities")
    .insert({ world_id: s.worldId, campaign_id: s.campaign_id, type: "consequence", name: q.name, status: "pending", tags: q.tags, fields })
    .select("id, name")
    .single();
  if (error) throw new Error(error.message);
  const ev = await supabase
    .from("session_events")
    .insert({ session_id: id, campaign_id: s.campaign_id, kind: "note", text: `Consequence: @[${data.name}](${data.id})`, entity_id: data.id })
    .select("id, kind, text, entity_id, created_at")
    .single();
  revalidatePath(`/w/${s.worldId}`, "layout");
  return { consequence: data, event: ev.data };
}

/** Mark a consequence landed, resolved or dropped from the prep list. */
export async function setConsequenceStatus(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const status = z.enum(["pending", "due", "resolved", "dropped"]).parse(form.get("status"));
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("entities").update({ status }).eq("id", id).eq("type", "consequence").select("world_id").single();
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${data.world_id}`, "layout");
}
