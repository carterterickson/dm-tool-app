"use server";

import { z } from "zod";
import { readBody } from "@/features/lore/data";
import { saveLinks } from "@/features/lore/links";
import { typeDef } from "@/features/lore/registry";
import { requireUser } from "@/features/worlds/data";
import { DEEPEN_FIELDS } from "@/features/sessions/prep";
import { BLOCK_TYPE_KEY, HANDOUTS_MAX } from "./catalog";
import { readScene, SCENE_MAX, writeScene } from "./scene";

const input = z.object({
  blockId: z.uuid(),
  key: z.enum(DEEPEN_FIELDS.map((f) => f.key) as [string, ...string[]]),
  value: z.string().max(SCENE_MAX),
}).refine((v) => v.key === "scene" || v.value.length <= (v.key === "handout" ? HANDOUTS_MAX : 4000), { message: "Too long" });

/**
 * One Deepen field written from the prep page straight onto the block (Stage 3), so Run and
 * the next session that reuses the block see it. DM-only fields go to entity_secrets.
 */
export async function saveBlockField(raw: { blockId: string; key: string; value: string }) {
  const parsed = input.parse(raw);
  const { blockId, key } = parsed;
  // The scene is JSON: keep only what readScene accepts.
  const value = key === "scene" ? writeScene(readScene(parsed.value)) : parsed.value;
  const { supabase } = await requireUser();
  const { data: e, error } = await supabase.from("entities").select("id, world_id, type, body, fields").eq("id", blockId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!e || e.type !== BLOCK_TYPE_KEY) throw new Error("Block not found");
  const def = typeDef(BLOCK_TYPE_KEY);
  const field = def.fields.find((f) => f.key === key);
  if (!field) throw new Error("Unknown field");
  const open = Object.fromEntries(Object.entries((e.fields ?? {}) as Record<string, unknown>).filter((kv): kv is [string, string] => typeof kv[1] === "string"));
  const { data: sec, error: secError } = await supabase.from("entity_secrets").select("body").eq("entity_id", blockId).maybeSingle();
  if (secError) throw new Error(secError.message);
  const dm = readBody(sec?.body);
  const dmFields = { ...(dm.fields ?? {}) };
  if (field.dm) {
    if (value.trim()) dmFields[key] = value;
    else delete dmFields[key];
    const { error: upError } = await supabase.from("entity_secrets").upsert({ entity_id: blockId, world_id: e.world_id, body: { md: dm.md ?? "", fields: dmFields } });
    if (upError) throw new Error(upError.message);
  } else {
    if (value.trim()) open[key] = value;
    else delete open[key];
    const { error: upError } = await supabase.from("entities").update({ fields: open }).eq("id", blockId);
    if (upError) throw new Error(upError.message);
  }
  await saveLinks(blockId, BLOCK_TYPE_KEY, readBody(e.body).md ?? "", dm.md ?? "", { ...open, ...dmFields }, def.fields);
  return { ok: true as const };
}
