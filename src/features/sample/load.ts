import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/types";
import { ART, buildSample } from "./build";
import { LIBRARY, WORLD_NAME } from "./content";

type Client = SupabaseClient<Database>;
type Result = PromiseLike<{ error: { message: string } | null }>;
type Writer = { insert: (rows: unknown) => Result; update: (row: unknown) => { eq: (col: string, v: string) => Result } };

import { SAMPLE_MARKER } from "./marker";
export { SAMPLE_MARKER };

const ART_DIR = join(process.cwd(), "src/features/sample/art");
const libKey = (worldId: string) => `sample-${worldId}`;

/** Ids of this user's sample worlds (normally zero or one). */
export async function sampleWorldIds(supabase: Client): Promise<string[]> {
  const { data, error } = await supabase.from("worlds").select("id").eq("summary", SAMPLE_MARKER);
  if (error) throw new Error(error.message);
  return (data ?? []).map((w) => w.id);
}

/**
 * Deletes a world with everything in it: rows cascade in the database, uploaded files are
 * removed from Storage first, and a sample world's Library book goes too.
 */
export async function deleteWorldFully(supabase: Client, worldId: string) {
  const storage = supabase.storage.from("assets");
  for (;;) {
    const { data, error } = await storage.list(worldId, { limit: 100 });
    if (error || !data?.length) break;
    const { error: rmError } = await storage.remove(data.map((f) => `${worldId}/${f.name}`));
    if (rmError) throw new Error(rmError.message);
    if (data.length < 100) break;
  }
  const { error } = await supabase.from("worlds").delete().eq("id", worldId);
  if (error) throw new Error(error.message);
  await supabase.from("content_sources").delete().eq("key", libKey(worldId));
}

/** Builds a fresh sample world. Any older sample world of this user is deleted first. */
export async function loadSampleWorld(supabase: Client, userId: string): Promise<{ worldId: string; campaignId: string }> {
  for (const id of await sampleWorldIds(supabase)) await deleteWorldFully(supabase, id);

  const { data: world, error } = await supabase.from("worlds").insert({ name: WORLD_NAME, summary: SAMPLE_MARKER, owner_id: userId }).select("id").single();
  if (error) throw new Error(error.message);
  const worldId = world.id;
  try {
    const assets = await uploadArt(supabase, worldId);
    const library = await saveLibrary(supabase, worldId, userId);
    const campaignId = crypto.randomUUID();
    const batches = buildSample({ worldId, campaignId, userId, library, assets, now: new Date(), uuid: () => crypto.randomUUID() });
    for (const { table, rows, update } of batches) {
      if (!rows.length) continue;
      // Rows are built generically; the database checks every column.
      const t = supabase.from(table as "worlds") as unknown as Writer;
      const { error: insertError } = update ? await t.update(rows[0]).eq("id", update.id) : await t.insert(rows);
      if (insertError) throw new Error(`${table}: ${insertError.message}`);
    }
    return { worldId, campaignId };
  } catch (e) {
    await deleteWorldFully(supabase, worldId).catch(() => {});
    throw e;
  }
}

async function uploadArt(supabase: Client, worldId: string) {
  const storage = supabase.storage.from("assets");
  const out: Record<string, { id: string; path: string; bytes: number }> = {};
  const rows: Database["public"]["Tables"]["assets"]["Insert"][] = [];
  await Promise.all(
    Object.entries(ART).map(async ([name, meta]) => {
      const file = await readFile(join(ART_DIR, `${name}.webp`));
      const id = crypto.randomUUID();
      const path = `${worldId}/${id}.webp`;
      const { error } = await storage.upload(path, file, { contentType: "image/webp", upsert: false });
      if (error) throw new Error(`Upload ${name}: ${error.message}`);
      out[name] = { id, path, bytes: file.byteLength };
      rows.push({
        id, world_id: worldId, kind: "image", name: niceName(name), path, mime: "image/webp", bytes: file.byteLength,
        width: meta.width, height: meta.height, folder: meta.folder, tags: meta.tags, license: "Made for the DM Tool sample world", source: "DM Tool sample",
      });
    }),
  );
  const { error } = await supabase.from("assets").insert(rows);
  if (error) throw new Error(`assets: ${error.message}`);
  return out;
}

/** "npc-mara" → "Mara (NPC)". */
function niceName(name: string) {
  const [kind, ...rest] = name.split("-");
  const label = rest.map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
  const tag = { npc: "NPC", pc: "PC", place: "place", map: "map", item: "item", creature: "creature", deity: "god", handout: "handout" }[kind] ?? kind;
  return `${label} (${tag})`;
}

/** A homebrew Library book for the sample world, with one stat block, spell and magic item. */
async function saveLibrary(supabase: Client, worldId: string, userId: string): Promise<Record<string, string>> {
  const { data: src, error } = await supabase
    .from("content_sources")
    .insert({ key: libKey(worldId), title: "Sample world homebrew", kind: "homebrew", owner_id: userId, license: "Sample content for testing." })
    .select("id")
    .single();
  if (error) throw new Error(`Library: ${error.message}`);
  const [creature, spell, item] = await Promise.all([
    supabase.rpc("save_creature", { p_source_id: src.id, p_item: LIBRARY.creature.item as unknown as Json }),
    supabase.rpc("save_entry", { p_source_id: src.id, p_kind: "spell", p_item: LIBRARY.spell.item as unknown as Json }),
    supabase.rpc("save_entry", { p_source_id: src.id, p_kind: "magic_item", p_item: LIBRARY.magicItem.item as unknown as Json }),
  ]);
  for (const r of [creature, spell, item]) if (r.error) throw new Error(`Library: ${r.error.message}`);
  return { [LIBRARY.creature.ref]: creature.data!, [LIBRARY.spell.ref]: spell.data!, [LIBRARY.magicItem.ref]: item.data! };
}
