"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { entriesById } from "@/features/compendium/data";
import { createStub } from "@/features/lore/actions";
import { readBody } from "@/features/lore/data";
import { monsterInfos } from "./data";
import { requireUser } from "@/features/worlds/data";
import { addMonster, formatFoes, MAX_GROUPS, monsterInfo, parseFoes, type FoeGroup, type MonsterInfo } from "./encounter";

const uuid = z.uuid();

export type MonsterHit = { id: string; name: string; cr: number | null; type: string; source: string };

const group = z.object({
  count: z.number().int().min(1).max(20),
  name: z.string().trim().min(1).max(80),
  libId: uuid.nullable(),
  cr: z.number().min(0).max(30).nullable(),
  hp: z.number().int().min(1).max(9999).nullable(),
  ac: z.number().int().min(1).max(40).nullable(),
  round: z.number().int().min(1).max(20),
  tactics: z.string().max(300),
});

/** Save the monster groups (DM-only field). */
export async function saveFoes(input: { worldId: string; campaignId: string; id: string; groups: FoeGroup[] }) {
  const id = uuid.parse(input.id);
  const groups = z.array(group).max(MAX_GROUPS).parse(input.groups);
  const { supabase } = await requireUser();
  const { data: e } = await supabase.from("entities").select("id, type, world_id, entity_secrets(body)").eq("id", id).single();
  if (!e || e.type !== "encounter") throw new Error("Encounter not found");
  const secret = Array.isArray(e.entity_secrets) ? e.entity_secrets[0] : e.entity_secrets;
  const body = readBody(secret?.body);
  const { error } = await supabase
    .from("entity_secrets")
    .upsert({ entity_id: id, world_id: e.world_id, body: { md: body.md ?? "", fields: { ...(body.fields ?? {}), foes: formatFoes(groups).slice(0, 4000) } } });
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${e.world_id}/c/${uuid.parse(input.campaignId)}/encounters/${id}`);
}

/** Monster search with CR and type filters (T-04.05.03). RLS limits it to the SRD and the DM's own books. */
/** Add AI "make it interesting" notes to the encounter's DM-only notes (prompt audit spot "encounter"). */
const NOTES_MAX = 8000;

export async function appendEncounterNotes(input: { campaignId: string; id: string; text: string }) {
  const id = uuid.parse(input.id);
  // 8,000 fits the six-part plan with its read-aloud text (note #429); readPlan caps each part.
  const text = z.string().trim().min(1).max(NOTES_MAX).parse(input.text);
  const { supabase } = await requireUser();
  const { data: e } = await supabase.from("entities").select("id, type, world_id, entity_secrets(body)").eq("id", id).single();
  if (!e || e.type !== "encounter") throw new Error("Encounter not found");
  const secret = Array.isArray(e.entity_secrets) ? e.entity_secrets[0] : e.entity_secrets;
  const body = readBody(secret?.body);
  const md = [body.md?.trim(), text].filter(Boolean).join("\n\n").slice(0, 20000);
  const { error } = await supabase.from("entity_secrets").upsert({ entity_id: id, world_id: e.world_id, body: { ...body, md, fields: body.fields ?? {} } });
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${e.world_id}/c/${uuid.parse(input.campaignId)}/encounters/${id}`);
}

export async function findMonsters(input: { q: string; crMin?: number | null; crMax?: number | null; type?: string }): Promise<MonsterHit[]> {
  const q = z.string().trim().max(100).parse(input.q ?? "");
  const crMin = z.number().min(0).max(30).nullish().parse(input.crMin);
  const crMax = z.number().min(0).max(30).nullish().parse(input.crMax);
  const type = z.string().trim().max(30).parse(input.type ?? "").toLowerCase();
  if (!q && crMin == null && crMax == null && !type) return [];
  const { supabase } = await requireUser();
  let rows = supabase
    .from("compendium_entries")
    .select("id, name, cr, creature_type, content_sources(title)")
    .eq("kind", "creature");
  if (q) rows = rows.ilike("name", `%${q.replace(/[%_\\]/g, "")}%`);
  if (crMin != null) rows = rows.gte("cr", crMin);
  if (crMax != null) rows = rows.lte("cr", crMax);
  if (type) rows = rows.ilike("creature_type", `${type.replace(/[%_\\]/g, "")}%`);
  const { data, error } = await rows.order("cr", { ascending: true }).order("name").limit(40);
  if (error) return [];
  return (data ?? []).map((r) => ({ id: r.id, name: r.name, cr: r.cr, type: r.creature_type ?? "", source: r.content_sources?.title ?? "" }));
}

/** Stat block facts for one picked monster. */
export async function monsterById(id: string): Promise<MonsterInfo | null> {
  const [info] = await monsterInfos([uuid.parse(id)]);
  return info ?? null;
}

/** "New encounter" on the list page: makes the entry, then opens the builder. */
export async function createEncounter(form: FormData) {
  const worldId = uuid.parse(form.get("worldId"));
  const campaignId = uuid.parse(form.get("campaignId"));
  const name = z.string().trim().min(1).max(200).parse(form.get("name"));
  const made = await createStub({ worldId, campaignId, name, type: "encounter" });
  redirect(`/w/${worldId}/c/${campaignId}/encounters/${made.id}`);
}

/** "Add to encounter" on a Library monster page: appends the monster, then opens the builder. */
export async function addMonsterToEncounter(form: FormData) {
  const encounterId = uuid.parse(form.get("encounterId"));
  const libId = uuid.parse(form.get("libId"));
  const count = z.coerce.number().int().min(1).max(20).parse(form.get("count") ?? 1);
  const e = (await entriesById([libId])).get(libId);
  if (!e || e.kind !== "creature") throw new Error("Monster not found");
  const info = (await monsterInfos([libId]))[0] ?? monsterInfo(e.id, e.name, e.data);
  const { supabase } = await requireUser();
  const { data: enc } = await supabase.from("entities").select("id, type, world_id, campaign_id, entity_secrets(body)").eq("id", encounterId).single();
  if (!enc || enc.type !== "encounter" || !enc.campaign_id) throw new Error("Encounter not found");
  const secret = Array.isArray(enc.entity_secrets) ? enc.entity_secrets[0] : enc.entity_secrets;
  const body = readBody(secret?.body);
  const groups = addMonster(parseFoes(body.fields?.foes), { libId, name: e.name, cr: info.cr }, count);
  if (!groups) throw new Error(`That encounter already has ${MAX_GROUPS} monster groups. Remove one in the builder first.`);
  const foes = formatFoes(groups);
  if (foes.length > 4000) throw new Error("That encounter's monster list is full. Shorten some tactics in the builder first.");
  const { error } = await supabase
    .from("entity_secrets")
    .upsert({ entity_id: enc.id, world_id: enc.world_id, body: { md: body.md ?? "", fields: { ...(body.fields ?? {}), foes } } });
  if (error) throw new Error(error.message);
  const path = `/w/${enc.world_id}/c/${enc.campaign_id}/encounters/${enc.id}`;
  revalidatePath(path);
  redirect(path);
}
