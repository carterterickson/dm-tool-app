"use server";

import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { z } from "zod";
import { patchPrep } from "@/features/sessions/patch-prep";
import { requireUser } from "@/features/worlds/data";
import { readBody } from "./data";
import { logAttitude } from "@/features/renown/renown";
import { attitudeAfterEdit } from "@/features/renown/actions";
import { newVisibility, splitFields, typeDef } from "./registry";
import { saveLinks } from "./links";
import { linkAll, matchNames } from "./unlinked";
import { unlinkedMentions } from "./unlinked-data";
import { appendIdea } from "./triage";
import { DEVELOP, freeShortGoal, home as homeOf, ideaLine, ideaNotes, LINE_MAX } from "./intake";
import { readPrep } from "@/features/sessions/prep";
import type { Json } from "@/lib/supabase/types";

import { backPath } from "@/lib/back-path";

const uuid = z.uuid();
const list = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 30)
    .map((s) => s.slice(0, 60));

const entityForm = z.object({
  id: uuid.optional(),
  worldId: uuid,
  campaignId: uuid.optional(),
  type: z.string().regex(/^[a-z][a-z_]{1,30}$/),
  name: z.string().trim().min(1).max(200),
  summary: z.string().trim().max(500).default(""),
  status: z.string().trim().max(40).default(""),
  parentId: uuid.optional(),
  md: z.string().max(100_000).default(""),
  dmMd: z.string().max(100_000).default(""),
  // "players" = a player hid their own PC page; the form keeps it as it is.
  visibility: z.enum(["dm", "party", "players"]).default("dm"),
});

const asObject = (v: Json | undefined): Record<string, Json | undefined> => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const opt = (v: FormDataEntryValue | null) => (v === null || v === "" ? undefined : String(v));

/** Create or update an entity with its DM-only notes and @-links (T-01.01.01, T-01.03.02, T-01.04.01). */
export async function saveEntity(form: FormData) {
  const parsed = entityForm.safeParse({
    id: opt(form.get("id")),
    worldId: form.get("worldId"),
    campaignId: opt(form.get("campaignId")),
    type: form.get("type"),
    name: form.get("name"),
    summary: opt(form.get("summary")),
    status: opt(form.get("status")),
    parentId: opt(form.get("parentId")),
    md: opt(form.get("md")),
    dmMd: opt(form.get("dmMd")),
    visibility: opt(form.get("visibility")),
  });
  if (!parsed.success) throw new Error("Check the form: " + parsed.error.issues[0]?.message);
  const v = parsed.data;
  const values: Record<string, string> = {};
  // Multi-select fields send one entry per ticked option; join them.
  for (const [k, val] of form.entries()) {
    if (!k.startsWith("f_")) continue;
    const key = k.slice(2);
    values[key] = values[key] ? `${values[key]}, ${String(val)}` : String(val);
  }
  const fields = splitFields(v.type, values);
  const def = typeDef(v.type);

  const { supabase } = await requireUser();
  const row = {
    world_id: v.worldId,
    campaign_id: def.scope === "campaign" ? (v.campaignId ?? null) : null,
    type: v.type,
    name: v.name,
    summary: v.summary,
    status: v.status,
    aliases: list(form.get("aliases")),
    tags: list(form.get("tags")).map((t) => t.toLowerCase()),
    parent_id: v.parentId ?? null,
    body: { md: v.md },
    fields: fields.open,
    ...(v.visibility === "players" ? {} : { visibility: v.visibility }),
  };

  // Renown typed in by hand (T-01.05.06): remember the old score so the band logic still runs.
  const oldScore =
    v.type === "renown" && v.id ? Number(((await supabase.from("entities").select("fields").eq("id", v.id).maybeSingle()).data?.fields as Record<string, unknown> | null)?.score) || 0 : 0;

  let id = v.id;
  if (id) {
    const { error } = await supabase.from("entities").update(row).eq("id", id);
    if (error) throw new Error(error.message);
  } else {
    const { data, error } = await supabase.from("entities").insert(row).select("id").single();
    if (error) throw new Error(error.message);
    id = data.id;
  }

  if (v.type === "renown") await attitudeAfterEdit(fields.open.toward, oldScore, Number(fields.open.score) || 0);

  // Attitude history (T-01.05.06): log a hand-made change.
  if (def.fields.some((f) => f.key === "attitude_log")) {
    const { data: prev } = await supabase.from("entity_secrets").select("body").eq("entity_id", id).maybeSingle();
    const was = readBody(prev?.body).fields?.attitude ?? "";
    const now = fields.dm.attitude ?? "";
    if (now && now !== was) fields.dm.attitude_log = logAttitude(fields.dm.attitude_log, was, now, "set by hand").slice(0, 4000);
  }

  const { error: secretError } = await supabase
    .from("entity_secrets")
    .upsert({ entity_id: id, world_id: v.worldId, body: { md: v.dmMd, fields: fields.dm } });
  if (secretError) throw new Error(secretError.message);

  await saveLinks(id, v.type, v.md, v.dmMd, { ...fields.open, ...fields.dm }, def.fields);

  revalidatePath(`/w/${v.worldId}`, "layout");
  // Replace, so Back from the saved entry skips the form (Carter, Dec 4). An edit opened from a
  // story page (Mysteries, Character Arcs…) goes back there instead (review #542).
  redirect(backPath(v.worldId, form.get("back")) ?? `/w/${v.worldId}/lore/${id}`, RedirectType.replace);
}


/** Stub entity from an @-mention or the off-script button. Returns its id for the editor. */
export async function createStub(input: { worldId: string; name: string; type: string; campaignId?: string; tags?: string[]; summary?: string; fields?: Record<string, string> }) {
  const worldId = uuid.parse(input.worldId);
  const name = z.string().trim().min(1).max(200).parse(input.name);
  const type = z.string().regex(/^[a-z][a-z_]{1,30}$/).parse(input.type);
  const def = typeDef(type);
  const { supabase } = await requireUser();
  const fields = splitFields(type, input.fields ?? {});
  const { data, error } = await supabase
    .from("entities")
    .insert({
      world_id: worldId,
      type,
      visibility: newVisibility(type),
      name,
      summary: (input.summary ?? "").slice(0, 500),
      tags: (input.tags ?? []).slice(0, 10),
      fields: fields.open,
      campaign_id: def.scope === "campaign" && input.campaignId ? uuid.parse(input.campaignId) : null,
    })
    .select("id, name, type")
    .single();
  if (error) throw new Error(error.message);
  if (Object.keys(fields.dm).length) {
    await supabase.from("entity_secrets").insert({ entity_id: data.id, world_id: worldId, body: { md: "", fields: fields.dm } });
  }
  revalidatePath(`/w/${worldId}`, "layout");
  return data;
}

export async function archiveEntity(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const worldId = uuid.parse(form.get("worldId"));
  const { supabase } = await requireUser();
  const { error } = await supabase.from("entities").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}`, "layout");
  redirect(loreListHref(worldId, form.get("type")));
}

export async function deleteEntity(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const worldId = uuid.parse(form.get("worldId"));
  if (form.get("confirm") !== "delete") throw new Error("Type delete to confirm");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("entities").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}`, "layout");
  redirect(loreListHref(worldId, form.get("type")));
}

/** Back to the list the entry came from: "NPCs" rather than all lore, when the type is known. */
function loreListHref(worldId: string, type: FormDataEntryValue | null) {
  return typeof type === "string" && /^[a-z_]+$/.test(type) ? `/w/${worldId}/lore?type=${type}` : `/w/${worldId}/lore`;
}

/** Phone quick capture (T-01.08.02): one text box, lands in the inbox. */
export async function captureIdea(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const text = z.string().trim().min(1).max(4000).parse(form.get("text"));
  const type = String(form.get("type") || "inbox");
  const firstLine = text.split("\n")[0].slice(0, 120);
  const { supabase } = await requireUser();
  const source = z.enum(["mine", "player", "table"]).catch("mine").parse(form.get("source"));
  const from = z.string().trim().max(80).catch("").parse(form.get("from") ?? "");
  const kind = typeDef(type).scope === "world" ? type : "inbox";
  const { error } = await supabase.from("entities").insert({
    world_id: worldId,
    type: kind,
    name: firstLine,
    body: { md: kind === "inbox" || source === "mine" ? text : `${text}\n\n${ideaNotes({ source, from })}` },
    ...(kind === "inbox" && source !== "mine" ? { fields: { source, ...(source === "player" && from ? { from } : {}) } } : {}),
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}/inbox`);
}

/** Triage: turn an inbox idea into a real entity type and open its editor. */
export async function convertIdea(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const worldId = uuid.parse(form.get("worldId"));
  const type = z.string().regex(/^[a-z][a-z_]{1,30}$/).parse(form.get("type"));
  if (typeDef(type).scope !== "world") throw new Error("Pick a lore type");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("entities").update({ type }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}`, "layout");
  redirect(`/w/${worldId}/lore/${id}/edit`);
}

/**
 * Triage in one tap: file an imported page as the type the DM picked, without leaving the
 * inbox, so a phone can sort a OneNote import quickly.
 */
export async function fileIdea(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const worldId = uuid.parse(form.get("worldId"));
  const type = z.string().regex(/^[a-z][a-z_]{1,30}$/).parse(form.get("type"));
  if (typeDef(type).scope !== "world" || type === "inbox") throw new Error("Pick a lore type");
  const { supabase } = await requireUser();
  const { data: row } = await supabase.from("entities").select("tags, body, fields").eq("id", id).eq("type", "inbox").maybeSingle();
  if (!row) throw new Error("That idea is gone. Reload the inbox.");
  const tags = ((row.tags as string[] | null) ?? []).filter((t) => t !== "needs-sorting");
  const notes = ideaNotes((row.fields ?? {}) as Record<string, string>);
  const md = readBody(row.body).md ?? "";
  const body = notes ? { ...((row.body ?? {}) as object), md: [md, notes].filter(Boolean).join("\n\n") } : row.body;
  const { error } = await supabase.from("entities").update({ type, tags, fields: {}, body }).eq("id", id).eq("type", "inbox");
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}`, "layout");
}

export async function discardIdea(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const worldId = uuid.parse(form.get("worldId"));
  const { supabase } = await requireUser();
  const { error } = await supabase.from("entities").delete().eq("id", id).eq("type", "inbox");
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}/inbox`);
}

async function inboxIdea(id: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("entities").select("id, name, body, fields, world_id").eq("id", id).eq("type", "inbox").single();
  if (error || !data) throw new Error("That idea is gone. Reload the inbox.");
  const notes = ideaNotes((data.fields ?? {}) as Record<string, string>);
  return { ...data, md: [readBody(data.body).md || data.name, notes].filter(Boolean).join("\n\n") };
}

/**
 * Triage: merge an idea into an existing entity (T-01.08.04). The text goes to the end of the
 * entity's DM-only notes, since a raw idea is for the DM until they decide otherwise.
 */
export async function mergeIdea(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const worldId = uuid.parse(form.get("worldId"));
  const targetId = uuid.parse(form.get("targetId"));
  const idea = await inboxIdea(id);
  const { supabase } = await requireUser();
  const { data: target, error } = await supabase.from("entities").select("id, type, body, fields, world_id").eq("id", targetId).single();
  if (error || !target || target.world_id !== worldId) throw new Error("Pick an entry in this world");
  const { data: sec, error: secError } = await supabase.from("entity_secrets").select("body").eq("entity_id", targetId).maybeSingle();
  if (secError) throw new Error(secError.message);
  const dm = readBody(sec?.body);
  const dmMd = appendIdea(dm.md ?? "", idea.md, new Date().toISOString().slice(0, 10));
  const { error: upError } = await supabase
    .from("entity_secrets")
    .upsert({ entity_id: targetId, world_id: worldId, body: { md: dmMd, fields: dm.fields ?? {} } });
  if (upError) throw new Error(upError.message);
  const open = (target.fields ?? {}) as Record<string, string>;
  await saveLinks(targetId, target.type, readBody(target.body).md ?? "", dmMd, { ...open, ...dm.fields }, typeDef(target.type).fields);
  await supabase.from("entities").delete().eq("id", id).eq("type", "inbox");
  revalidatePath(`/w/${worldId}`, "layout");
}

/** Idea intake, Develop: who, what, where, why, how, and what happens if the PCs ignore it. */
export async function developIdea(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const worldId = uuid.parse(form.get("worldId"));
  const { supabase } = await requireUser();
  const { data: row } = await supabase.from("entities").select("fields").eq("id", id).eq("type", "inbox").maybeSingle();
  if (!row) throw new Error("That idea is gone. Reload the inbox.");
  const fields = { ...((row.fields ?? {}) as Record<string, string>) };
  for (const d of DEVELOP) fields[d.key] = z.string().trim().max(600).catch("").parse(form.get(d.key) ?? "");
  const { error } = await supabase.from("entities").update({ fields }).eq("id", id).eq("type", "inbox");
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}/inbox`);
}

/**
 * Idea intake, Give it one home: a prep step of a session, a beat in a PC's arc, a faction's
 * short-term goal, or parked for the idea shelf (prep step 4).
 */
export async function homeIdea(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const worldId = uuid.parse(form.get("worldId"));
  const h = homeOf(String(form.get("home") ?? ""));
  if (!h) throw new Error("Pick a home for the idea");
  const { supabase } = await requireUser();
  const { data: row } = await supabase.from("entities").select("id, name, body, fields, world_id").eq("id", id).eq("type", "inbox").maybeSingle();
  if (!row || row.world_id !== worldId) throw new Error("That idea is gone. Reload the inbox.");
  const fields = (row.fields ?? {}) as Record<string, string>;
  const line = ideaLine(readBody(row.body).md || row.name, fields);

  if (h.key !== "park" && line.length > LINE_MAX.prep) throw new Error(`This idea and its answers come to ${line.length} characters; one line holds ${LINE_MAX.prep}. Shorten it, or merge it into an entry.`);

  if (h.key === "park") {
    const { error } = await supabase.from("entities").update({ fields: { ...fields, parked: new Date().toISOString().slice(0, 10) } }).eq("id", id);
    if (error) throw new Error(error.message);
  } else if (h.key === "arc" || h.key === "faction") {
    const targetId = uuid.parse(form.get(h.key === "arc" ? "pcId" : "factionId"));
    const { data: target } = await supabase.from("entities").select("id, type, world_id").eq("id", targetId).single();
    if (!target || target.world_id !== worldId || target.type !== (h.key === "arc" ? "pc" : "faction")) throw new Error("Pick one from this world");
    const { data: sec, error: secError } = await supabase.from("entity_secrets").select("body").eq("entity_id", targetId).maybeSingle();
    if (secError) throw new Error(secError.message);
    const dm = readBody(sec?.body);
    const dmFields = { ...(dm.fields ?? {}) };
    if (h.key === "arc") {
      dmFields.hooks = [dmFields.hooks?.trim(), `[planted] ${line}`].filter(Boolean).join("\n");
    } else {
      const slot = freeShortGoal(dmFields);
      if (!slot) throw new Error("That faction already has two short-term goals. Finish or clear one first.");
      if (line.length > LINE_MAX.goal) throw new Error(`A short-term goal holds ${LINE_MAX.goal} characters and this idea has ${line.length}. Shorten it, or send it to a prep step.`);
      dmFields[slot] = line;
    }
    const { error } = await supabase.from("entity_secrets").upsert({ entity_id: targetId, world_id: worldId, body: { md: dm.md ?? "", fields: dmFields } });
    if (error) throw new Error(error.message);
    await supabase.from("entities").delete().eq("id", id).eq("type", "inbox");
  } else {
    const sessionId = uuid.parse(form.get("sessionId"));
    const { data: session, error } = await supabase.from("sessions").select("id, prep, campaign_id").eq("id", sessionId).single();
    if (error || !session) throw new Error("Session not found");
    const { data: campaign } = await supabase.from("campaigns").select("world_id").eq("id", session.campaign_id).maybeSingle();
    if (campaign?.world_id !== worldId) throw new Error("Pick a session from this world");
    const prep = readPrep(session.prep);
    const sec = prep.sections.find((x) => x.key === h.section);
    if (!sec) throw new Error("That prep step is missing");
    sec.items.push({ id: `idea-${id.slice(0, 8)}`, text: `${h.prefix}${line}`, done: false });
    sec.hidden = false;
    await patchPrep(sessionId, { sections: prep.sections });
    await supabase.from("entities").delete().eq("id", id).eq("type", "inbox");
  }
  revalidatePath(`/w/${worldId}`, "layout");
}

/**
 * "Link all" for unlinked mentions (T-01.04.04): rewrites every plain mention of the entity
 * in other notes as an @-link and refreshes those pages' links. Version history keeps the old text.
 */
export async function linkAllMentions(input: { worldId: string; entityId: string }): Promise<number> {
  const worldId = uuid.parse(input.worldId);
  const entityId = uuid.parse(input.entityId);
  const { supabase } = await requireUser();
  const { data: target } = await supabase.from("entities").select("id, name, aliases").eq("id", entityId).eq("world_id", worldId).maybeSingle();
  if (!target) throw new Error("Entity not found");
  const names = matchNames(target.name, target.aliases).slice(0, 4);
  const sources = await unlinkedMentions(worldId, target);
  let total = 0;
  for (const s of sources) {
    const { md, count } = linkAll(s.md, names, entityId);
    if (!count) continue;
    if (s.dm) {
      const { data: row } = await supabase.from("entity_secrets").select("body").eq("entity_id", s.id).single();
      const { error } = await supabase.from("entity_secrets").update({ body: { ...asObject(row?.body), md } }).eq("entity_id", s.id);
      if (error) throw new Error(error.message);
    } else {
      const { data: row } = await supabase.from("entities").select("body").eq("id", s.id).single();
      const { error } = await supabase.from("entities").update({ body: { ...asObject(row?.body), md } }).eq("id", s.id);
      if (error) throw new Error(error.message);
    }
    total += count;
  }
  // Refresh each touched page's link rows from its saved notes and fields.
  for (const id of new Set(sources.map((s) => s.id))) {
    const [{ data: e }, { data: sec }] = await Promise.all([
      supabase.from("entities").select("type, body, fields").eq("id", id).single(),
      supabase.from("entity_secrets").select("body").eq("entity_id", id).maybeSingle(),
    ]);
    if (!e) continue;
    const dm = readBody(sec?.body);
    const open = Object.fromEntries(Object.entries((e.fields ?? {}) as Record<string, unknown>).filter((kv): kv is [string, string] => typeof kv[1] === "string"));
    await saveLinks(id, e.type, readBody(e.body).md ?? "", dm.md ?? "", { ...open, ...(dm.fields ?? {}) }, typeDef(e.type).fields);
  }
  revalidatePath(`/w/${worldId}`, "layout");
  return total;
}

/** Quick attitude change from the cockpit (T-05.08.02). Stored with the NPC's DM-only fields. */
export async function setAttitude(input: { entityId: string; attitude: string }) {
  const entityId = uuid.parse(input.entityId);
  const attitude = z.enum(["hostile", "wary", "neutral", "friendly", "allied"]).parse(input.attitude);
  const { supabase } = await requireUser();
  const { data: e } = await supabase.from("entities").select("id, world_id, type").eq("id", entityId).maybeSingle();
  if (!e || e.type !== "npc") throw new Error("NPC not found");
  const { data: sec } = await supabase.from("entity_secrets").select("body").eq("entity_id", entityId).maybeSingle();
  const body = asObject(sec?.body);
  const fields = asObject(body.fields as Json | undefined);
  const { error } = await supabase
    .from("entity_secrets")
    .upsert({
      entity_id: entityId,
      world_id: e.world_id,
      body: { ...body, fields: { ...fields, attitude, attitude_log: logAttitude(typeof fields.attitude_log === "string" ? fields.attitude_log : "", typeof fields.attitude === "string" ? fields.attitude : "", attitude, "at the table").slice(0, 4000) } },
    });
  if (error) throw new Error(error.message);
  return attitude;
}

const bulkInput = z.object({
  worldId: uuid,
  ids: z.array(uuid).min(1).max(200),
  op: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("tag"), tag: z.string().trim().toLowerCase().min(1).max(60).regex(/^[^\s,#]+$/) }),
    z.object({ kind: z.literal("visibility"), visibility: z.enum(["dm", "party"]) }),
    z.object({ kind: z.literal("archive") }),
  ]),
});

/** Bulk actions on the lore list (T-01.01.07): add a tag, change visibility, or archive. Returns how many changed. */
export async function bulkLore(input: z.input<typeof bulkInput>): Promise<number> {
  const { worldId, ids, op } = bulkInput.parse(input);
  const { supabase } = await requireUser();
  if (op.kind === "tag") {
    const { data, error } = await supabase.from("entities").select("id, tags").eq("world_id", worldId).in("id", ids);
    if (error) throw new Error(error.message);
    // Entries already at the 30-tag cap are skipped and not counted.
    const todo = data.filter((r) => !r.tags.includes(op.tag) && r.tags.length < 30);
    for (const r of todo) {
      const { error: e } = await supabase.from("entities").update({ tags: [...r.tags, op.tag] }).eq("id", r.id);
      if (e) throw new Error(e.message);
    }
    revalidatePath(`/w/${worldId}`, "layout");
    return todo.length;
  }
  const patch = op.kind === "archive" ? { archived_at: new Date().toISOString() } : { visibility: op.visibility };
  const { data, error } = await supabase.from("entities").update(patch).eq("world_id", worldId).in("id", ids).select("id");
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}`, "layout");
  return data.length;
}
