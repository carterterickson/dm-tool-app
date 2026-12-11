"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readBody } from "@/features/lore/data";
import { typeDef } from "@/features/lore/registry";
import type { StoryRow } from "@/features/sessions/prep";
import { requireUser } from "@/features/worlds/data";
import { formatHooks, parseHooks, reinforce, tickClock, type Effect, type Hook } from "./living";
import { advanceText, campaignDate, staleCopies, stepLabel } from "./campaign-date";
import { campaignClock } from "./data";
import { STARTER_PUZZLES } from "./puzzles";
import { ARC_STAGES, ARC_TYPES } from "./arcs";
import { approvedEvents } from "./world-turn-schema";
import { readTurn } from "@/features/sessions/plan";
import { patchPrep } from "@/features/sessions/patch-prep";
import { frontImpulse } from "./front-kinds";

const uuid = z.uuid();
const M3_QUICK = ["arc", "beat", "moment", "conclusion", "foreshadow", "situation", "front", "clock", "event", "rumor", "clue", "thread", "secret", "pc_arc"] as const;
const DEFAULT_STATUS: Record<string, string> = {
  arc: "active", beat: "planned", moment: "idea", conclusion: "open", foreshadow: "planted", situation: "active",
  front: "active", clock: "running", event: "happened", rumor: "unheard", clue: "unfound", thread: "open", puzzle: "ready", secret: "hidden", pc_arc: "active",
};

/** Read one entity with DM fields merged in. */
async function load(id: string) {
  const { supabase } = await requireUser();
  const { data: e } = await supabase
    .from("entities")
    .select("id, name, type, status, summary, fields, world_id, campaign_id, entity_secrets(body)")
    .eq("id", uuid.parse(id))
    .single();
  if (!e) throw new Error("Not found");
  const secret = Array.isArray(e.entity_secrets) ? e.entity_secrets[0] : e.entity_secrets;
  const dm = readBody(secret?.body);
  const row: StoryRow = { id: e.id, name: e.name, type: e.type, status: e.status, summary: e.summary, fields: { ...((e.fields ?? {}) as Record<string, string>), ...(dm.fields ?? {}) } };
  return { row, worldId: e.world_id, campaignId: e.campaign_id, open: (e.fields ?? {}) as Record<string, string>, dm };
}

/** Merge field values into an entity, sending DM-only fields to entity_secrets. */
async function patch(id: string, values: Record<string, string>, status?: string) {
  const cur = await load(id);
  const def = typeDef(cur.row.type);
  const dmKeys = new Set(def.fields.filter((f) => f.dm).map((f) => f.key));
  const open = { ...cur.open };
  const dmFields = { ...(cur.dm.fields ?? {}) };
  let dmChanged = false;
  for (const [k, v] of Object.entries(values)) {
    const val = String(v).slice(0, 4000);
    if (dmKeys.has(k)) {
      dmFields[k] = val;
      dmChanged = true;
    } else open[k] = val;
  }
  const { supabase } = await requireUser();
  const { error } = await supabase.from("entities").update({ fields: open, ...(status ? { status } : {}) }).eq("id", cur.row.id);
  if (error) throw new Error(error.message);
  if (dmChanged) {
    const { error: e2 } = await supabase
      .from("entity_secrets")
      .upsert({ entity_id: cur.row.id, world_id: cur.worldId, body: { md: cur.dm.md ?? "", fields: dmFields } });
    if (e2) throw new Error(e2.message);
  }
  return cur;
}

async function create(input: { worldId: string; campaignId: string | null; type: string; name: string; status?: string; summary?: string; fields?: Record<string, string> }) {
  const def = typeDef(input.type);
  const open: Record<string, string> = {};
  const dm: Record<string, string> = {};
  for (const [k, v] of Object.entries(input.fields ?? {})) {
    if (!v) continue;
    (def.fields.find((f) => f.key === k)?.dm ? dm : open)[k] = String(v).slice(0, 4000);
  }
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("entities")
    .insert({
      world_id: input.worldId,
      campaign_id: def.scope === "campaign" || input.type === "consequence" ? input.campaignId : null,
      type: input.type,
      name: input.name.slice(0, 200),
      summary: (input.summary ?? "").slice(0, 500),
      status: input.status ?? DEFAULT_STATUS[input.type] ?? "",
      fields: open,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  if (Object.keys(dm).length) {
    const { error: e2 } = await supabase.from("entity_secrets").insert({ entity_id: data.id, world_id: input.worldId, body: { md: "", fields: dm } });
    if (e2) throw new Error(e2.message);
  }
  return data.id;
}

async function logToLive(campaignId: string | null, text: string, entityId: string, data: Record<string, string | number> = {}) {
  if (!campaignId) return;
  const { supabase } = await requireUser();
  const { data: live } = await supabase.from("sessions").select("id").eq("campaign_id", campaignId).eq("status", "live").limit(1).maybeSingle();
  if (!live) return;
  await supabase.from("session_events").insert({ session_id: live.id, campaign_id: campaignId, kind: "note", text: text.slice(0, 4000), entity_id: entityId, data });
}

const done = (worldId: string) => revalidatePath(`/w/${worldId}`, "layout");

/** Quick add from the M3 boards. Extra template values come in as f_<key>. */
export async function quickAdd(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = form.get("campaignId") ? uuid.parse(form.get("campaignId")) : null;
  const type = z.enum(M3_QUICK).parse(form.get("type"));
  const name = z.string().trim().min(1).max(200).parse(form.get("name"));
  const fields: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (k.startsWith("f_") && String(v)) fields[k.slice(2)] = String(v);
  // A new front starts with its kind's impulse (#308); the DM edits it from there.
  if (type === "front" && fields.danger && !fields.impulse) fields.impulse = frontImpulse(fields.danger);
  await create({ worldId, campaignId, type, name, fields });
  done(worldId);
}

/** Add a story entry the DM picked from AI suggestions (clues, rumors…); same rules as quickAdd. */
export async function aiQuickAdd(raw: { worldId: string; campaignId: string | null; type: string; name: string; summary?: string; fields?: Record<string, string> }) {
  const worldId = uuid.parse(raw.worldId);
  const campaignId = raw.campaignId ? uuid.parse(raw.campaignId) : null;
  const type = z.enum(M3_QUICK).parse(raw.type);
  const name = z.string().trim().min(1).max(200).parse(raw.name.trim().slice(0, 200));
  const fields = z.record(z.string().regex(/^[a-z_0-9]{1,40}$/), z.string().max(2000)).parse(raw.fields ?? {});
  const summary = z.string().max(500).parse((raw.summary ?? "").trim().slice(0, 500));
  for (const k of Object.keys(fields)) if (!fields[k]) delete fields[k];
  const id = await create({ worldId, campaignId, type, name, summary, fields });
  done(worldId);
  return { id };
}

/**
 * Add an AI-suggested secret with its clues in one go (card #580): the secret keeps how much it
 * matters (1 Minor, 2 Useful, 3 Key) and each clue points back to it, with where it can be found.
 */
export async function aiAddSecret(raw: { worldId: string; campaignId: string; name: string; summary?: string; importance: number; clues: { name: string; where?: string }[] }) {
  const worldId = uuid.parse(raw.worldId);
  const campaignId = uuid.parse(raw.campaignId);
  const name = z.string().trim().min(1).max(200).parse(raw.name.trim().slice(0, 200));
  const summary = z.string().max(500).parse((raw.summary ?? "").trim().slice(0, 500));
  const importance = z.number().int().min(1).max(3).parse(raw.importance);
  const clues = z
    .array(z.object({ name: z.string().trim().min(1).max(200), where: z.string().trim().max(300).optional() }))
    .max(5)
    .parse(raw.clues.map((c) => ({ name: c.name.trim().slice(0, 200), where: (c.where ?? "").trim().slice(0, 300) })).filter((c) => c.name));
  const id = await create({ worldId, campaignId, type: "secret", name, summary, fields: { importance: String(importance) } });
  for (const c of clues) await create({ worldId, campaignId, type: "clue", name: c.name, fields: { secret: id, where: c.where ?? "" } });
  done(worldId);
  return { id, clues: clues.length };
}

/** Save AI-written puzzle parts the DM kept (hints, fail-forward, solution); only empty ones are filled. */
export async function fillPuzzle(raw: { id: string; values: Record<string, string> }) {
  const id = uuid.parse(raw.id);
  const values = z.record(z.enum(["solution", "hint1", "hint2", "hint3", "fail_forward"]), z.string().trim().max(2000)).parse(raw.values);
  const cur = await load(id);
  if (cur.row.type !== "puzzle") throw new Error("Not a puzzle");
  const keep = Object.fromEntries(Object.entries(values).filter(([k, v]) => v && !String(cur.row.fields[k] ?? "").trim()));
  if (Object.keys(keep).length) await patch(id, keep);
  done(cur.worldId);
}

/** Set one template field from a board control. */
export async function setField(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const key = z.string().regex(/^[a-z_0-9]{1,40}$/).parse(form.get("key"));
  const value = z.string().max(4000).parse(form.get("value") ?? "");
  const cur = await patch(id, { [key]: value });
  done(cur.worldId);
}

/**
 * Give a faction its goal clock in this campaign from the faction tracker: pick a clock, start a new
 * one, or clear it (Carter's review #200). Factions are world-wide and clocks belong to one campaign,
 * so the campaign's link is the clock's `owner`. The faction's own `goal_clock` is only kept in step
 * when it points at a clock in this campaign, so one campaign never overwrites another's pick.
 */
export async function setFactionClock(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const choice = z.string().parse(form.get("clock") ?? "");
  const cur = await load(id);
  if (cur.row.type !== "faction") throw new Error("Not a faction");
  const { supabase } = await requireUser();
  const { data: owned, error } = await supabase.from("entities").select("id, fields").eq("campaign_id", campaignId).eq("type", "clock").is("archived_at", null);
  if (error) throw new Error(error.message);
  const here = new Set((owned ?? []).map((c) => c.id));
  let clockId = "";
  if (choice === "new") {
    const name = z.string().trim().min(1).max(200).parse(form.get("name"));
    const segments = z.enum(["4", "6", "8", "10", "12"]).parse(form.get("segments") ?? "6");
    clockId = await create({ worldId: cur.worldId, campaignId, type: "clock", name, fields: { segments, filled: "0", owner: id } });
  } else if (choice) {
    const clock = await load(uuid.parse(choice));
    if (clock.row.type !== "clock" || clock.campaignId !== campaignId) throw new Error("Not a clock in this campaign");
    clockId = clock.row.id;
  }
  // This campaign's other clocks stop belonging to the faction, so its goal clock here is the one picked.
  for (const c of owned ?? []) {
    const f = (c.fields ?? {}) as Record<string, string>;
    if (f.owner === id && c.id !== clockId) await patch(c.id, { owner: "" });
  }
  if (clockId && choice !== "new") await patch(clockId, { owner: id });
  const prev = cur.row.fields.goal_clock ?? "";
  if (!prev || here.has(prev)) await patch(id, { goal_clock: clockId });
  done(cur.worldId);
}

/** Tick or untick a clock (T-07.02.03). A full clock fires its trigger as a world event and starts the next clock. */
export async function tick(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const by = z.coerce.number().int().min(-12).max(12).parse(form.get("by") ?? 1);
  const reason = z.string().trim().max(300).parse(form.get("reason") ?? "");
  const cur = await load(id);
  const t = tickClock(cur.row, by);
  await patch(id, { filled: String(t.filled) }, t.status);
  await logToLive(cur.campaignId, `${cur.row.name}: ${by > 0 ? "+" : ""}${by}${reason ? ` (${reason})` : ""}`, id, { clock: id, by, filled: t.filled });
  if (t.fired) await fire(cur.worldId, cur.campaignId, cur.row, t.fired);
  done(cur.worldId);
}

async function fire(worldId: string, campaignId: string | null, clock: StoryRow, fired: { trigger: string; start: string | null }) {
  const name = fired.trigger.split("\n")[0].slice(0, 200);
  await create({ worldId, campaignId, type: "event", name, fields: { source: clock.id } });
  // T-07.02.05: a full clock is due fallout for next prep. Uses the M2 "consequence" type;
  // only player-safe link fields, so it is safe before or after M2 adds the type.
  await create({
    worldId,
    campaignId,
    type: "consequence",
    name,
    status: "due",
    fields: { trigger: "condition", trigger_when: `Clock full: ${clock.name}`.slice(0, 200), ...(clock.fields.owner ? { affects: clock.fields.owner } : {}) },
  });
  if (fired.start) {
    const next = await load(fired.start).catch(() => null);
    if (next && next.row.status !== "full") await patch(next.row.id, {}, "running");
  }
}

/** Party marker (T-03.01.04): the party is now at this beat. */
export async function setPartyBeat(form: FormData) {
  const arcId = uuid.parse(form.get("arcId"));
  const beatId = uuid.parse(form.get("beatId"));
  const arc = await load(arcId);
  const old = arc.row.fields.current_beat;
  if (old && old !== beatId) {
    const prev = await load(old).catch(() => null);
    if (prev?.row.status === "in play") await patch(old, {}, "done");
  }
  await patch(arcId, { current_beat: beatId });
  const session = form.get("session");
  await patch(beatId, session ? { session: String(z.coerce.number().int().min(0).max(10000).parse(session)) } : {}, "in play");
  done(arc.worldId);
}

/** Move a beat up or down within its arc (stands in for drag-to-reorder). */
export async function moveBeat(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const order = z.coerce.number().int().min(0).max(999).parse(form.get("order"));
  const swapId = form.get("swapId") ? uuid.parse(form.get("swapId")) : null;
  const swapOrder = z.coerce.number().int().min(0).max(999).parse(form.get("swapOrder") ?? 0);
  const cur = await patch(id, { order: String(order) });
  if (swapId) await patch(swapId, { order: String(swapOrder) });
  done(cur.worldId);
}

/** Save a new beat order after a drag (T-03.01.03). */
export async function reorderBeats(order: { id: string; order: number }[]) {
  const list = z.array(z.object({ id: uuid, order: z.number().int().min(0).max(999) })).max(200).parse(order);
  let worldId = "";
  for (const b of list) worldId = (await patch(b.id, { order: String(b.order) })).worldId;
  if (worldId) done(worldId);
}

/** Mark the next grim portent as happened (or step back). */
export async function stepPortent(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const by = z.coerce.number().int().min(-1).max(1).parse(form.get("by") ?? 1);
  const cur = await load(id);
  const n = Math.max(0, (Number(cur.row.fields.portents_done) || 0) + by);
  await patch(id, { portents_done: String(n) });
  if (by > 0) await logToLive(cur.campaignId, `Warning sign: ${cur.row.name} step ${n}`, id);
  done(cur.worldId);
}

/** Reinforce a foreshadowing hint in the current session (T-03.07.03). */
export async function reinforceHint(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const session = z.coerce.number().int().min(0).max(10000).parse(form.get("session"));
  const cur = await load(id);
  await patch(id, { reinforced_in: reinforce(cur.row.fields.reinforced_in, session) }, cur.row.status === "planted" ? "reinforced" : undefined);
  done(cur.worldId);
}

/** Change one backstory hook's status (T-03.02.03). */
export async function setHook(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const index = z.coerce.number().int().min(0).max(100).parse(form.get("index"));
  const status = z.enum(["unused", "planted", "in play", "paid off"]).parse(form.get("status"));
  const cur = await load(id);
  const hooks: Hook[] = parseHooks(cur.row.fields.hooks);
  if (!hooks[index]) return;
  hooks[index] = { ...hooks[index], status };
  await patch(id, { hooks: formatHooks(hooks) });
  done(cur.worldId);
}

/** Character Arcs sheet: set a PC's arc type or stage straight from the sheet. */
export async function setArcField(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const field = z.enum(["arc_type", "arc_stage"]).parse(form.get("field"));
  const options: readonly string[] = field === "arc_type" ? Object.keys(ARC_TYPES) : ARC_STAGES;
  const value = z.string().parse(form.get("value") ?? "");
  if (value && !options.includes(value)) throw new Error("Pick one of the listed options");
  const cur = await load(id);
  if (cur.row.type !== "pc") throw new Error("Only PCs have arcs");
  await patch(id, { [field]: value });
  done(cur.worldId);
}

/** Save an AI-suggested (or typed) obstacle or struggle for a PC from the Character Arcs sheet. */
export async function setArcText(raw: { id: string; field: "obstacle" | "struggle"; value: string }) {
  const id = uuid.parse(raw.id);
  const field = z.enum(["obstacle", "struggle"]).parse(raw.field);
  const value = z.string().trim().min(1).max(2000).parse(raw.value);
  const cur = await load(id);
  if (cur.row.type !== "pc") throw new Error("Only PCs have arcs");
  await patch(id, { [field]: value });
  done(cur.worldId);
}

/** Copy a starter puzzle into the world's library (T-03.10.03). */
export async function addStarterPuzzle(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const p = STARTER_PUZZLES.find((x) => x.key === form.get("key"));
  if (!p) throw new Error("Unknown puzzle");
  await create({
    worldId,
    campaignId: null,
    type: "puzzle",
    name: p.name,
    status: "ready",
    summary: p.setup.slice(0, 500),
    fields: { kind: p.kind, setup: p.setup, solution: p.solution, hint1: p.hints[0], hint2: p.hints[1], hint3: p.hints[2], fail_forward: p.failForward },
  });
  done(worldId);
}

/** A rumor was heard at the table: mark it, or save a derived one as a heard rumor. */
export async function hearRumor(input: { worldId: string; campaignId: string; rumorId: string | null; text: string; truth: string; where: string | null; source: string | null }) {
  const worldId = uuid.parse(input.worldId);
  if (input.rumorId) {
    const cur = await patch(uuid.parse(input.rumorId), {}, "heard");
    await logToLive(cur.campaignId, `Rumor heard: ${cur.row.name}`, cur.row.id);
  } else {
    const id = await create({
      worldId,
      campaignId: uuid.parse(input.campaignId),
      type: "rumor",
      name: z.string().trim().min(1).max(200).parse(input.text),
      status: "heard",
      fields: {
        truth: z.enum(["true", "partly", "false"]).parse(input.truth),
        ...(input.where ? { where: uuid.parse(input.where) } : {}),
        ...(input.source ? { source: uuid.parse(input.source) } : {}),
      },
    });
    await logToLive(uuid.parse(input.campaignId), `Rumor heard: ${input.text}`, id);
  }
  done(worldId);
}


/**
 * Apply an approved world turn (T-07.04.02–04): each event becomes a World event entity tagged
 * with the turn number, clocks tick (full clocks fire), portents advance, and chosen events
 * also become unheard rumors.
 */
export async function applyWorldTurn(input: { worldId: string; campaignId: string; when: string; events: unknown; /** Prep's World turn step: the session whose plan this is, so it's marked applied with the turn. */ session?: { id: string; plan: unknown } }) {
  const worldId = uuid.parse(input.worldId);
  const campaignId = uuid.parse(input.campaignId);
  const when = z.string().trim().max(120).parse(input.when);
  const events = approvedEvents.parse(input.events);
  const { supabase } = await requireUser();
  const sessionId = input.session ? uuid.parse(input.session.id) : null;
  if (sessionId) {
    // Never apply one session's plan twice (a reload before autosave, a second tab).
    const { data: row } = await supabase.from("sessions").select("prep, campaign_id").eq("id", sessionId).single();
    if (!row || row.campaign_id !== campaignId) throw new Error("That session isn't in this campaign.");
    const was = readTurn(((row.prep ?? {}) as Record<string, unknown>).turn);
    if (was?.applied) return { turn: was.applied, count: 0 };
  }
  const { data: prev } = await supabase.from("entities").select("fields").eq("campaign_id", campaignId).eq("type", "event");
  const turn = Math.max(0, ...(prev ?? []).map((e) => Number((e.fields as Record<string, string>)?.turn) || 0)) + 1;
  for (const e of events) {
    const id = await create({
      worldId,
      campaignId,
      type: "event",
      name: e.text,
      status: e.secret ? "secret" : e.rumor ? "rumored" : "happened",
      fields: { turn: String(turn), when, ...(e.source ? { source: e.source } : {}) },
    });
    if (e.rumor) await create({ worldId, campaignId, type: "rumor", name: e.text, status: "unheard", fields: { truth: "true", source: id } });
    for (const fx of e.effects as Effect[]) {
      if (fx.kind === "tick") {
        const cur = await load(fx.clock);
        const t = tickClock(cur.row, fx.by);
        await patch(fx.clock, { filled: String(t.filled) }, t.status);
        if (t.fired) await fire(worldId, campaignId, cur.row, t.fired);
      } else if (fx.kind === "portent") {
        const cur = await load(fx.front);
        await patch(fx.front, { portents_done: String((Number(cur.row.fields.portents_done) || 0) + 1) });
      } else if (fx.kind === "field") {
        await patch(fx.entity, fx.values);
      } else {
        await patch(fx.entity, {}, fx.status);
      }
    }
  }
  if (sessionId) {
    const plan = readTurn(input.session!.plan) ?? { moves: {}, news: [] };
    await patchPrep(sessionId, { turn: { ...plan, applied: turn } });
  }
  done(worldId);
  return { turn, count: events.length };
}

const timeStep = z.object({ amount: z.coerce.number().int().min(1).max(10000), unit: z.enum(["hours", "days", "weeks", "months", "years"]) });

/**
 * "Advance time" for a campaign (T-02.07.04): moves the date on the session in play and logs
 * "Time passes" to it when it is live. Hours under a day are logged but leave the date as is.
 */
export async function advanceCampaignTime(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const step = timeStep.parse({ amount: form.get("amount"), unit: form.get("unit") });
  const { calendar, sessions } = await campaignClock(worldId, campaignId);
  const now = campaignDate(sessions, calendar?.today ?? "");
  if (!calendar) throw new Error("Set up a calendar under Build → Calendar first.");
  if (!now.session) throw new Error("Add a session first.");
  const next = advanceText(calendar, now.text || calendar.today || "", step);
  if (!next) throw new Error(`The calendar can't read the date "${now.text}". Set it on the session first.`);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("sessions").update({ in_world_date: next }).eq("id", now.session.id);
  if (error) throw new Error(error.message);
  const stale = staleCopies(sessions, now.session, now.text);
  if (stale.length) await supabase.from("sessions").update({ in_world_date: next }).in("id", stale);
  if (now.session.status === "live")
    await supabase.from("session_events").insert({
      session_id: now.session.id,
      campaign_id: campaignId,
      kind: "note",
      text: `Time passes: ${stepLabel(step)}. Now ${next}.`,
      data: { time: step.amount, unit: step.unit, from: now.text, to: next },
    });
  done(worldId);
  return next;
}
