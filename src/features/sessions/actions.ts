"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { readBody } from "@/features/lore/data";
import { requireUser } from "@/features/worlds/data";
import type { Json, SessionEventKind } from "@/lib/supabase/types";
import { patchPrep } from "./patch-prep";
import { PRESENCE, readAttendance, readPrep, readPrepBlocks, type Attendance, type Prep, type PrepBlocks, type PrepMeta } from "./prep";

const uuid = z.uuid();

async function campaignWorld(campaignId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("campaigns").select("world_id").eq("id", campaignId).single();
  if (!data) throw new Error("Campaign not found");
  return data.world_id;
}

/** New session with the next number (T-04.01.01). Opens its prep, or its cockpit with then=run. */
export async function createSession(form: FormData) {
  const campaignId = uuid.parse(form.get("campaignId"));
  const title = z.string().trim().max(200).parse(form.get("title") ?? "");
  const { supabase } = await requireUser();
  const { data: last } = await supabase
    .from("sessions")
    .select("number, location_id, in_world_date")
    .eq("campaign_id", campaignId)
    .order("number", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("sessions")
    .insert({
      campaign_id: campaignId,
      number: (last?.number ?? 0) + 1,
      title,
      location_id: last?.location_id ?? null,
      in_world_date: last?.in_world_date ?? "",
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const worldId = await campaignWorld(campaignId);
  revalidatePath(`/w/${worldId}/c/${campaignId}`, "layout");
  // "Start session 1 now" on an empty Run page goes straight to the cockpit (note #255).
  redirect(`/w/${worldId}/c/${campaignId}/s/${data.id}${form.get("then") === "run" ? "/run" : ""}`);
}

const meta = z.object({
  id: uuid,
  title: z.string().trim().max(200),
  play_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  in_world_date: z.string().trim().max(120),
  location_id: uuid.nullable(),
  recap: z.string().max(20000),
});

export async function saveSessionMeta(form: FormData) {
  const v = meta.parse({
    id: form.get("id"),
    title: form.get("title") ?? "",
    play_date: form.get("play_date") || null,
    in_world_date: form.get("in_world_date") ?? "",
    location_id: form.get("location_id") || null,
    recap: form.get("recap") ?? "",
  });
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("sessions").update(v).eq("id", v.id).select("campaign_id").single();
  if (error) throw new Error(error.message);
  revalidatePath(`/w`, "layout");
  void data;
}

/** Autosaved prep (F-04.03). Only the sections and done marks are written, so the clock, timer and attendance keep their own values. */
export async function savePrep(sessionId: string, prep: Prep) {
  const id = uuid.parse(sessionId);
  const clean = readPrep(prep);
  await patchPrep(id, { sections: clean.sections, done: clean.done ?? [], spotlight: clean.spotlight ?? [], turn: clean.turn ?? null, start: clean.start ?? null });
  return { savedAt: new Date().toISOString() };
}

/** Attendance (T-04.01.02): present, late or absent per PC, stored beside the checklist. */
export async function setAttendance(sessionId: string, attendance: Attendance) {
  const id = uuid.parse(sessionId);
  const saved = await patchPrep(id, { attendance: readAttendance(attendance) });
  return saved.attendance;
}

/** In-world clock (T-05.01.05), prep timer (T-04.03.04) and pacing (T-05.10), stored beside the checklist. */
export async function setPrepMeta(sessionId: string, meta: PrepMeta) {
  const id = uuid.parse(sessionId);
  const count = z.number().int().min(0).max(1e8);
  const parsed = z
    .object({
      clock: count.optional(),
      prepSeconds: count.optional(),
      plannedEnd: z.number().int().min(0).max(1439).nullable().optional(),
      breakEvery: z.number().int().min(0).max(600).optional(),
      pausedAt: count.nullable().optional(),
      pausedMinutes: count.optional(),
    })
    .parse(meta);
  const set = Object.fromEntries(Object.entries(parsed).filter(([, v]) => v !== undefined && v !== null));
  const drop = (["plannedEnd", "pausedAt"] as const).filter((k) => parsed[k] === null);
  const saved = await patchPrep(id, set, [...drop]);
  return { clock: saved.clock, prepSeconds: saved.prepSeconds, plannedEnd: saved.plannedEnd, breakEvery: saved.breakEvery, pausedAt: saved.pausedAt, pausedMinutes: saved.pausedMinutes };
}

/** Tonight's blocks, spares and Deepen marks (Stage 3). Their own key, so checklist saves can't roll them back. */
export async function setPrepBlocks(sessionId: string, blocks: PrepBlocks) {
  const id = uuid.parse(sessionId);
  const clean = readPrepBlocks(blocks) ?? { order: [], spares: [] };
  const saved = await patchPrep(id, { blocks: clean });
  return saved.blocks ?? { order: [], spares: [] };
}

/** Lifecycle (T-04.01.04): planned → prepped → live → played. */
export async function setSessionStatus(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const status = z.enum(["planned", "prepped", "live", "played"]).parse(form.get("status"));
  const { supabase } = await requireUser();
  const patch: { status: typeof status; started_at?: string; ended_at?: string } = { status };
  if (status === "live") patch.started_at = new Date().toISOString();
  if (status === "played") patch.ended_at = new Date().toISOString();
  const { data, error } = await supabase.from("sessions").update(patch).eq("id", id).select("campaign_id").single();
  if (error) throw new Error(error.message);
  const worldId = await campaignWorld(data.campaign_id);
  revalidatePath(`/w/${worldId}/c/${data.campaign_id}`, "layout");
  if (status === "live") redirect(`/w/${worldId}/c/${data.campaign_id}/s/${id}/run`);
  if (status === "played") redirect(`/w/${worldId}/c/${data.campaign_id}/s/${id}/after`);
}

async function sessionRow(sessionId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("sessions").select("id, number, campaign_id").eq("id", sessionId).single();
  if (!data) throw new Error("Session not found");
  return data;
}

/** Log something that happened at the table (T-05.07.02, T-05.07.03). */
export async function logEvent(input: { sessionId: string; kind: SessionEventKind; text: string; entityId?: string; data?: Json }) {
  const s = await sessionRow(uuid.parse(input.sessionId));
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("session_events")
    .insert({
      session_id: s.id,
      campaign_id: s.campaign_id,
      kind: input.kind,
      text: z.string().max(4000).parse(input.text),
      entity_id: input.entityId ? uuid.parse(input.entityId) : null,
      data: (input.data ?? {}) as NonNullable<Json>,
    })
    .select("id, kind, text, entity_id, data, created_at")
    .single();
  if (error) throw new Error(error.message);
  return data;
}

async function mergeFields(entityId: string, patch: Record<string, string>, status?: string, dmPatch?: Record<string, string>) {
  const { supabase } = await requireUser();
  const { data: e } = await supabase.from("entities").select("fields, world_id").eq("id", entityId).single();
  if (!e) throw new Error("Not found");
  const fields = { ...((e.fields ?? {}) as Record<string, string>), ...patch };
  const { error } = await supabase
    .from("entities")
    .update({ fields, ...(status ? { status } : {}) })
    .eq("id", entityId);
  if (error) throw new Error(error.message);
  if (dmPatch) {
    const { data: sec } = await supabase.from("entity_secrets").select("body").eq("entity_id", entityId).maybeSingle();
    const body = readBody(sec?.body);
    await supabase
      .from("entity_secrets")
      .upsert({ entity_id: entityId, world_id: e.world_id, body: { md: body.md ?? "", fields: { ...body.fields, ...dmPatch } } });
  }
  return e.world_id;
}

/**
 * Reveal (T-03.04.05): marks the secret revealed, records which PCs learned it and when,
 * and logs it. `text` may hold PC mentions so the log links to each PC.
 */
export async function revealSecret(input: { sessionId: string; secretId: string; to: string; partial?: boolean; pcIds?: string[]; text?: string }) {
  const s = await sessionRow(uuid.parse(input.sessionId));
  const to = z.string().trim().max(200).parse(input.to || "the party");
  const pcIds = z.array(uuid).max(20).parse(input.pcIds ?? []);
  const who = z.string().trim().max(1500).parse(input.text || to);
  await mergeFields(
    uuid.parse(input.secretId),
    input.partial ? {} : { revealed_to: to, revealed_in: String(s.number), ...(pcIds.length ? { revealed_pcs: pcIds.join(",") } : {}) },
    input.partial ? "hinted" : "revealed",
  );
  return logEvent({
    sessionId: s.id,
    kind: "reveal",
    text: `${input.partial ? "Hinted" : "Revealed"} to ${who}`,
    entityId: input.secretId,
    data: pcIds.length ? { pcs: pcIds } : undefined,
  });
}

/** Clue found; also logs it so the debrief sees it. */
export async function markClueFound(input: { sessionId: string; clueId: string }) {
  const s = await sessionRow(uuid.parse(input.sessionId));
  await mergeFields(uuid.parse(input.clueId), {}, "found");
  return logEvent({ sessionId: s.id, kind: "clue", text: "Clue found", entityId: input.clueId });
}

/** Thread touched this session: resets staleness (T-03.03.03). */
export async function touchThread(input: { sessionId: string; threadId: string; status?: string }) {
  const s = await sessionRow(uuid.parse(input.sessionId));
  const status = input.status ? z.enum(["open", "hot", "cooling", "resolved", "dropped"]).parse(input.status) : undefined;
  await mergeFields(uuid.parse(input.threadId), { last_session: String(s.number) }, status);
  return logEvent({ sessionId: s.id, kind: "thread", text: status ? `Thread now ${status}` : "Thread came up", entityId: input.threadId });
}

/** Quick status change from the story board. */
export async function setEntityStatus(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const status = z.string().trim().max(40).parse(form.get("status"));
  const worldId = await mergeFields(id, {}, status);
  revalidatePath(`/w/${worldId}`, "layout");
}

/** Quick add from the story board or cockpit (T-03.03.04). */
export async function quickAddStory(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const type = z.enum(["thread", "secret", "clue", "pc"]).parse(form.get("type"));
  const name = z.string().trim().min(1).max(200).parse(form.get("name"));
  const status = { thread: "open", secret: "hidden", clue: "unfound", pc: "active" }[type];
  const fields: Record<string, string> = {};
  if (type === "secret") fields.importance = String(form.get("importance") || "2");
  const secretFor = form.get("secret");
  if (type === "clue" && secretFor) fields.secret = uuid.parse(secretFor);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("entities").insert({ world_id: worldId, campaign_id: campaignId, type, name, status, fields });
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}`, "layout");
}

/**
 * Start a session from Run with the PCs who are playing (Carter, Dec 2 review #107).
 * Ticked PCs are present, the rest absent; then the session goes live and Run opens.
 */
export async function startSession(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const playing = new Set(form.getAll("pc").map((v) => uuid.parse(v)));
  const all = form.getAll("all").map((v) => uuid.parse(v));
  // The start popup sends "at:<pc id>" = present | late | absent; older forms send ticked "pc" boxes.
  const at = (pc: string) => z.enum(PRESENCE).safeParse(form.get(`at:${pc}`));
  if (all.length)
    await patchPrep(id, {
      attendance: Object.fromEntries(all.map((pc) => { const a = at(pc); return [pc, a.success ? a.data : playing.has(pc) ? "present" : "absent"]; })) as Attendance,
    });
  const start = new FormData();
  start.set("id", id);
  start.set("status", "live");
  await setSessionStatus(start);
}

/**
 * Started by accident: put the session back to planned and drop what Run logged
 * (table log and any fight). Prep, notes in prep and attendance stay.
 */
export async function discardSessionRun(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const { supabase } = await requireUser();
  const { data: s, error } = await supabase.from("sessions").select("campaign_id, status").eq("id", id).single();
  if (error || !s) throw new Error("Session not found");
  if (s.status === "played") throw new Error("This session is already played. Edit its log instead.");
  const [ev, cb] = await Promise.all([
    supabase.from("session_events").delete().eq("session_id", id),
    supabase.from("combats").delete().eq("session_id", id),
  ]);
  if (ev.error || cb.error) throw new Error((ev.error ?? cb.error)!.message);
  const { error: up } = await supabase.from("sessions").update({ status: "planned", started_at: null }).eq("id", id);
  if (up) throw new Error(up.message);
  // Outcome taps are run history (Run around blocks): they go with the log; the prep itself stays.
  await patchPrep(id, {}, ["taps"]);
  const worldId = await campaignWorld(s.campaign_id);
  revalidatePath(`/w/${worldId}/c/${s.campaign_id}`, "layout");
  redirect(`/w/${worldId}/c/${s.campaign_id}/s/${id}`);
}
