"use server";

import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { defaultGrid, type Grid } from "@/features/maps/geometry";
import type { MapState } from "@/features/maps/state";
import { readFeatures, type Feature } from "@/features/maps/world";
import type { Json } from "@/lib/supabase/types";
import { autoTags, gridFromName, kindFromMime, niceName } from "./files";

const uuid = z.uuid();
const tags = z.array(z.string().trim().toLowerCase().min(1).max(40)).max(30);

const newAsset = z.object({
  id: z.uuid(),
  worldId: z.uuid(),
  filename: z.string().min(1).max(300),
  path: z.string().max(400),
  thumbPath: z.string().max(400).nullable(),
  mime: z.string().max(100),
  bytes: z.number().int().min(0).max(52428800),
  width: z.number().int().min(1).max(30000).nullable(),
  height: z.number().int().min(1).max(30000).nullable(),
  asMap: z.boolean(),
});

/** Records an uploaded file (the browser already put it in Storage). Auto-tags from the filename. */
export async function createAsset(input: z.input<typeof newAsset>) {
  const a = newAsset.parse(input);
  const { supabase } = await requireUser();
  const t = autoTags(a.filename);
  if (a.asMap && !t.includes("map")) t.push("map");
  const { data, error } = await supabase
    .from("assets")
    .insert({
      id: a.id,
      world_id: a.worldId,
      kind: kindFromMime(a.mime),
      name: niceName(a.filename),
      path: a.path,
      thumb_path: a.thumbPath,
      mime: a.mime,
      bytes: a.bytes,
      width: a.width,
      height: a.height,
      tags: t,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data;
}

const patch = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  tags: tags.optional(),
  folder: z.string().trim().max(120).optional(),
  license: z.string().trim().max(300).optional(),
  source: z.string().trim().max(500).optional(),
});

export async function updateAsset(id: string, input: z.input<typeof patch>) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("assets").update(patch.parse(input)).eq("id", uuid.parse(id));
  if (error) throw new Error(error.message);
}

/** Deletes the row and its files. */
export async function deleteAsset(id: string) {
  const { supabase } = await requireUser();
  const { data: a } = await supabase.from("assets").select("path, thumb_path").eq("id", uuid.parse(id)).maybeSingle();
  if (!a) return;
  await supabase.storage.from("assets").remove([a.path, ...(a.thumb_path ? [a.thumb_path] : [])]);
  const { error } = await supabase.from("assets").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

const role = z.enum(["portrait", "token", "map", "handout", "ambience", "other"]);

export async function linkAsset(input: { assetId: string; entityId: string; role: string }) {
  const { supabase } = await requireUser();
  const assetId = uuid.parse(input.assetId);
  const { data: a } = await supabase.from("assets").select("world_id").eq("id", assetId).single();
  if (!a) throw new Error("Asset not found");
  const { error } = await supabase
    .from("asset_links")
    .upsert({ asset_id: assetId, entity_id: uuid.parse(input.entityId), world_id: a.world_id, role: role.parse(input.role) });
  if (error) throw new Error(error.message);
}

export async function unlinkAsset(input: { assetId: string; entityId: string; role: string }) {
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("asset_links")
    .delete()
    .eq("asset_id", uuid.parse(input.assetId))
    .eq("entity_id", uuid.parse(input.entityId))
    .eq("role", role.parse(input.role));
  if (error) throw new Error(error.message);
}

/** A battle map from an image asset. "_30x20" in the filename pre-fits the grid. */
export async function createMapFromAsset(input: { worldId: string; assetId: string; name: string; kind?: "battle" | "world" }) {
  const { supabase } = await requireUser();
  const assetId = uuid.parse(input.assetId);
  const { data: a } = await supabase.from("assets").select("name, width, tags").eq("id", assetId).single();
  if (!a) throw new Error("Asset not found");
  const g: Grid = defaultGrid();
  const cells = gridFromName(a.name.replace(/\s/g, "_"));
  if (cells && a.width) g.size = a.width / cells.cols;
  const { data, error } = await supabase
    .from("maps")
    .insert({
      world_id: uuid.parse(input.worldId),
      name: z.string().trim().min(1).max(200).parse(input.name),
      kind: input.kind === "world" ? "world" : "battle",
      asset_id: assetId,
      grid: g as unknown as NonNullable<Json>,
      // "built" marks a map the map maker can reopen; a copy made from its picture has no design of its own.
      tags: a.tags.filter((t) => t !== "map" && t !== "built"),
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id };
}

/** Autosave tokens and fog for a map, per session (null = the prep copy). */
export async function saveMapState(input: { mapId: string; sessionId: string | null; state: MapState }) {
  const { supabase } = await requireUser();
  const mapId = uuid.parse(input.mapId);
  const sessionId = input.sessionId ? uuid.parse(input.sessionId) : null;
  const json = JSON.stringify(input.state);
  if (json.length > 900_000) throw new Error("Map state is too large");
  const { data: m } = await supabase.from("maps").select("world_id").eq("id", mapId).single();
  if (!m) throw new Error("Map not found");
  const { error } = await supabase
    .from("map_states")
    .upsert(
      { map_id: mapId, world_id: m.world_id, session_id: sessionId, state: input.state as unknown as NonNullable<Json> },
      { onConflict: "map_id,session_id" },
    );
  if (error) throw new Error(error.message);
}

export async function saveMapSettings(input: { mapId: string; grid?: Grid; parentId?: string | null; name?: string; tags?: string[]; features?: Feature[] }) {
  const { supabase } = await requireUser();
  const update: { grid?: NonNullable<Json>; parent_id?: string | null; name?: string; tags?: string[]; features?: NonNullable<Json> } = {};
  if (input.features) {
    const f = readFeatures(input.features);
    if (JSON.stringify(f).length > 500_000 || f.length > 2000) throw new Error("Too many map features");
    update.features = f as unknown as NonNullable<Json>;
  }
  if (input.grid) update.grid = input.grid as unknown as NonNullable<Json>;
  if (input.parentId !== undefined) {
    const parentId = input.parentId ? uuid.parse(input.parentId) : null;
    if (parentId === input.mapId) throw new Error("A map can't sit inside itself");
    update.parent_id = parentId;
  }
  if (input.name) update.name = z.string().trim().min(1).max(200).parse(input.name);
  if (input.tags) update.tags = tags.parse(input.tags);
  const { error } = await supabase.from("maps").update(update).eq("id", uuid.parse(input.mapId));
  if (error) throw new Error(error.message);
}

/** Links a map to a place or site entity (maps.location_id), or unlinks it. */
export async function linkMapToPlace(input: { mapId: string; placeId: string | null }) {
  const { supabase } = await requireUser();
  const placeId = input.placeId ? uuid.parse(input.placeId) : null;
  if (placeId) {
    const { data: e } = await supabase.from("entities").select("type").eq("id", placeId).single();
    if (!e || !["location", "site"].includes(e.type)) throw new Error("Maps link to places and sites");
  }
  const { error } = await supabase.from("maps").update({ location_id: placeId }).eq("id", uuid.parse(input.mapId));
  if (error) throw new Error(error.message);
}

/** Makes `assetId` the entity's only portrait (its page banner), unlinking any earlier one. The files stay in Assets. */
export async function setPortrait(input: { assetId: string; entityId: string }) {
  const { supabase } = await requireUser();
  const assetId = uuid.parse(input.assetId);
  const entityId = uuid.parse(input.entityId);
  const { data: a } = await supabase.from("assets").select("world_id").eq("id", assetId).single();
  if (!a) throw new Error("Asset not found");
  const { error: del } = await supabase.from("asset_links").delete().eq("entity_id", entityId).eq("role", "portrait");
  if (del) throw new Error(del.message);
  const { error } = await supabase.from("asset_links").upsert({ asset_id: assetId, entity_id: entityId, world_id: a.world_id, role: "portrait" });
  if (error) throw new Error(error.message);
}

/** Crop panel (card #423): saves where a picture sits in the banner frame, 0 (top shows) to 100 (bottom shows). */
export async function setPictureFocus(input: { assetId: string; focusY: number }) {
  const { supabase } = await requireUser();
  const assetId = uuid.parse(input.assetId);
  const focusY = Math.round(z.number().min(0).max(100).parse(input.focusY) * 10) / 10;
  const { data, error } = await supabase.from("assets").update({ focus_y: focusY }).eq("id", assetId).select("id");
  if (error) throw new Error(error.message.includes("focus_y") ? "Run the picture framing database update first." : error.message);
  if (!data?.length) throw new Error("Picture not found");
}
