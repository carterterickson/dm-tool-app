"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { connectedLine, mention } from "@/features/create/plan";
import { saveLinks } from "@/features/lore/links";
import { typeDef } from "@/features/lore/registry";
import { requireUser } from "@/features/worlds/data";
import { BUDDY_TYPES, RULE_TOPIC_KEYS, RULE_TYPE } from "./buddy";

const uuid = z.uuid();
const TYPE_KEYS = BUDDY_TYPES.map((t) => t.key) as [string, ...string[]];
const topic = z.enum(RULE_TOPIC_KEYS as [string, ...string[]]);

const entry = z.object({
  type: z.enum(TYPE_KEYS),
  name: z.string().trim().min(1).max(200),
  summary: z.string().trim().max(500).default(""),
  details: z.string().max(20_000).default(""),
  secret: z.string().max(20_000).default(""),
  /** party = the players know this; dm = a secret. */
  visibility: z.enum(["dm", "party"]).default("dm"),
  links: z.array(uuid).max(12).default([]),
  /** "Make this a world rule?" answered yes: confirmed rules based on this entry. */
  rules: z.array(z.object({ topic, text: z.string().trim().min(3).max(500) })).max(3).default([]),
});
const saveInput = z.object({ worldId: uuid, entries: z.array(entry).min(1).max(12) });

export type SaveResult = { ok: true; saved: { id: string; name: string }[]; rules: number } | { ok: false; error: string };

/** Save the buddy's checked ideas as entries, with their links and any new world rules. */
export async function saveBuddyEntries(raw: z.input<typeof saveInput>): Promise<SaveResult> {
  const parsed = saveInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Check the entries: " + (parsed.error.issues[0]?.message ?? "something is off") };
  const { worldId, entries } = parsed.data;
  const { supabase } = await requireUser();
  const ids = [...new Set(entries.flatMap((e) => e.links))];
  const { data: linked, error: le } = ids.length
    ? await supabase.from("entities").select("id, name").eq("world_id", worldId).in("id", ids)
    : { data: [] as { id: string; name: string }[], error: null };
  if (le) return { ok: false, error: "Couldn't read the linked entries. Try again." };
  const nameOf = new Map((linked ?? []).map((l) => [l.id, l.name]));

  const saved: { id: string; name: string }[] = [];
  let rules = 0;
  for (const e of entries) {
    const links = e.links.filter((id) => nameOf.has(id)).map((id) => ({ id, name: nameOf.get(id)! }));
    const md = [e.details.trim(), connectedLine(links)].filter(Boolean).join("\n\n");
    const { data, error } = await supabase
      .from("entities")
      .insert({ world_id: worldId, type: e.type, name: e.name, summary: e.summary, body: { md }, fields: {}, visibility: e.visibility, tags: [] })
      .select("id, name")
      .single();
    if (error) return { ok: false, error: error.message };
    if (e.secret.trim()) {
      const { error: se } = await supabase.from("entity_secrets").upsert({ entity_id: data.id, world_id: worldId, body: { md: e.secret.trim(), fields: {} } });
      if (se) return { ok: false, error: se.message };
    }
    await saveLinks(data.id, e.type, md, e.secret, {}, typeDef(e.type).fields);
    saved.push(data);
    for (const r of e.rules) {
      await insertRule(worldId, r.topic, r.text, mention(data.name, data.id), "confirmed");
      rules++;
    }
  }
  revalidatePath(`/w/${worldId}`, "layout");
  return { ok: true, saved, rules };
}

async function insertRule(worldId: string, t: string, text: string, basedOn: string, status: "confirmed" | "draft") {
  const { supabase } = await requireUser();
  const fields = { topic: t, ...(basedOn ? { based_on: basedOn } : {}) };
  const { data, error } = await supabase
    .from("entities")
    .insert({ world_id: worldId, type: RULE_TYPE, name: text.length > 80 ? `${text.slice(0, 77).trimEnd()}…` : text, summary: text, status, fields, visibility: "dm", tags: [] })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  if (basedOn) await saveLinks(data.id, RULE_TYPE, "", "", fields, typeDef(RULE_TYPE).fields);
  return data.id;
}

const addInput = z.object({ worldId: uuid, topic, text: z.string().trim().min(3).max(500) });

/** A rule the DM typed in: confirmed straight away. */
export async function addWorldRule(raw: z.input<typeof addInput>): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const parsed = addInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Write the rule in a sentence." };
  try {
    const id = await insertRule(parsed.data.worldId, parsed.data.topic, parsed.data.text, "", "confirmed");
    revalidatePath(`/w/${parsed.data.worldId}`, "layout");
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't save the rule." };
  }
}

const setInput = z.object({
  worldId: uuid,
  id: uuid,
  /** confirm, edit the text (also confirms), or drop (archived, so it can come back from Changes & trash). */
  action: z.enum(["confirm", "edit", "drop"]),
  text: z.string().trim().max(500).optional(),
});

/** Confirm, edit or drop one world rule. */
export async function setWorldRule(raw: z.input<typeof setInput>): Promise<{ ok: boolean; error?: string }> {
  const parsed = setInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "That rule couldn't be changed." };
  const v = parsed.data;
  const { supabase } = await requireUser();
  const patch =
    v.action === "drop"
      ? { archived_at: new Date().toISOString() }
      : v.action === "edit" && v.text
        ? { status: "confirmed", summary: v.text, name: v.text.length > 80 ? `${v.text.slice(0, 77).trimEnd()}…` : v.text }
        : { status: "confirmed" };
  const { error } = await supabase.from("entities").update(patch).eq("id", v.id).eq("world_id", v.worldId).eq("type", RULE_TYPE);
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/w/${v.worldId}`, "layout");
  return { ok: true };
}
