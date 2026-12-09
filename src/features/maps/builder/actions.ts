"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { readGrid } from "../geometry";
import { carryAreaLinks, readMapState, remapMapState, type Drawing, type FogArea, type Layout, type MapState } from "../state";
import { relayout } from "./doc";
import type { Json } from "@/lib/supabase/types";

const uuid = z.uuid();
const pt = z.object({ x: z.number().finite(), y: z.number().finite() });
const area = z.object({ id: z.string().max(60), label: z.string().max(120), points: z.array(pt).min(3).max(4000) });
const drawing = z.object({ id: z.string().max(60), kind: z.literal("text"), at: pt, text: z.string().max(120), color: z.string().max(20), size: z.number().min(4).max(400), dmOnly: z.literal(true) });

const input = z.object({
  worldId: uuid,
  mapId: uuid,
  isNew: z.boolean(),
  /** Grid the previous picture was drawn on (cell size and shape), read from the previous design. */
  prevLayout: z.object({ px: z.number().min(1).max(1000), shape: z.enum(["hex", "square"]) }).optional(),
  name: z.string().trim().min(1).max(200),
  template: z.string().max(40),
  path: z.string().max(400),
  thumbPath: z.string().max(400),
  bytes: z.number().int().min(1).max(52428800),
  width: z.number().int().min(1).max(30000),
  height: z.number().int().min(1).max(30000),
  grid: z.record(z.string(), z.unknown()),
  areas: z.array(area).max(300),
  drawings: z.array(drawing).max(300),
});

/** Parts of the prep copy the map maker owns; everything else (tokens, fog, the DM's own drawings) stays. */
const OWN = "b-";

/**
 * Saves a map made in "Build here": the players' picture as an asset, the battle map with its grid,
 * and rooms (fog areas) plus DM marks (DM-only drawings) in the prep copy. The browser has already
 * put the picture, its thumbnail and the editable design in Storage.
 */
export async function saveBuiltMap(raw: z.input<typeof input>): Promise<{ mapId: string }> {
  const a = input.parse(raw);
  const { supabase } = await requireUser();
  const own = (p: string) => p.startsWith(`${a.worldId}/`);
  if (!own(a.path) || !own(a.thumbPath)) throw new Error("Files must sit in this world");
  const gridJson = readGrid(a.grid) as unknown as NonNullable<Json>;
  const tags = ["built", a.template].filter(Boolean);
  const g = readGrid(a.grid);
  const layout: Layout = { px: g.size, shape: g.type === "hex" ? "hex" : "square" };

  if (a.isNew) {
    const assetId = crypto.randomUUID();
    const { error: e1 } = await supabase.from("assets").insert({ id: assetId, world_id: a.worldId, kind: "image", name: a.name, path: a.path, thumb_path: a.thumbPath, mime: "image/webp", bytes: a.bytes, width: a.width, height: a.height, tags: ["map", ...tags], source: "Built in DM Tool" });
    if (e1) throw new Error(e1.message);
    const { error: e2 } = await supabase.from("maps").insert({ id: a.mapId, world_id: a.worldId, name: a.name, kind: "battle", asset_id: assetId, grid: gridJson, tags });
    if (e2) throw new Error(e2.message);
  } else {
    const { data: m } = await supabase.from("maps").select("asset_id, tags").eq("id", a.mapId).single();
    if (!m) throw new Error("Map not found");
    // If another map (or a handout) also uses this picture, give this map a picture of its own instead of
    // changing theirs under them; otherwise replace it in place and drop the old files.
    const shared = m.asset_id ? await assetShared(supabase, m.asset_id, a.mapId) : false;
    let assetId = m.asset_id;
    if (!m.asset_id || shared) {
      assetId = crypto.randomUUID();
      const { error } = await supabase.from("assets").insert({ id: assetId, world_id: a.worldId, kind: "image", name: a.name, path: a.path, thumb_path: a.thumbPath, mime: "image/webp", bytes: a.bytes, width: a.width, height: a.height, tags: ["map", ...tags], source: "Built in DM Tool" });
      if (error) throw new Error(error.message);
    } else {
      const { data: old } = await supabase.from("assets").select("path, thumb_path").eq("id", m.asset_id!).maybeSingle();
      const { error } = await supabase.from("assets").update({ name: a.name, path: a.path, thumb_path: a.thumbPath, bytes: a.bytes, width: a.width, height: a.height }).eq("id", m.asset_id!);
      if (error) throw new Error(error.message);
      const gone = [old?.path, old?.thumb_path].filter((p): p is string => !!p && p !== a.path && p !== a.thumbPath);
      if (gone.length) await supabase.storage.from("assets").remove(gone);
    }
    const { error } = await supabase.from("maps").update({ asset_id: assetId, name: a.name, grid: gridJson, tags: [...new Set([...m.tags, ...tags])] }).eq("id", a.mapId);
    if (error) throw new Error(error.message);
  }

  // Every copy of the map (the prep copy and each session's copy) gets the builder's new rooms and marks.
  // Session tokens, fog changes and the DM's own drawings stay. A redrawn picture can get a new cell size
  // or shape, so those move with it. Each copy records the grid it is laid out for, so a retried save never
  // moves a copy twice; copies saved before that use the previous picture's grid, read from the previous design.
  const { data: copies } = await supabase.from("map_states").select("id, session_id, state").eq("map_id", a.mapId);
  for (const c of copies ?? []) {
    let st = readMapState(c.state);
    const from = st.layout ?? a.prevLayout;
    if (from && (from.px !== layout.px || from.shape !== layout.shape)) st = remapMapState(st, relayout(from, layout), layout.px / from.px);
    const next: MapState = {
      ...st,
      areas: [...st.areas.filter((x) => !x.id.startsWith(OWN)), ...carryAreaLinks(st.areas.filter((x) => x.id.startsWith(OWN)), a.areas as FogArea[])],
      drawings: [...st.drawings.filter((d) => !d.id.startsWith(OWN)), ...(a.drawings as Drawing[])],
      layout,
    };
    const { error } = await supabase.from("map_states").update({ state: next as unknown as NonNullable<Json> }).eq("id", c.id);
    if (error) throw new Error(error.message);
  }
  if (!(copies ?? []).some((c) => c.session_id === null)) {
    const state: MapState = { ...readMapState(null), areas: a.areas as FogArea[], drawings: a.drawings as Drawing[], layout };
    const { error } = await supabase
      .from("map_states")
      .upsert({ map_id: a.mapId, world_id: a.worldId, session_id: null, state: state as unknown as NonNullable<Json> }, { onConflict: "map_id,session_id" });
    if (error) throw new Error(error.message);
  }
  // The map page is cached in the browser; drop it so it opens the new picture, grid and rooms
  // (a stale copy kept the old size and could save its old rooms back over the new ones).
  revalidatePath(`/w/${a.worldId}/maps/${a.mapId}`);
  revalidatePath(`/w/${a.worldId}/maps`);
  return { mapId: a.mapId };
}

/** True when a picture is used by anything besides this map: another map or a handout. */
async function assetShared(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], assetId: string, mapId: string) {
  const [maps, handouts] = await Promise.all([
    supabase.from("maps").select("id", { count: "exact", head: true }).eq("asset_id", assetId).neq("id", mapId),
    supabase.from("handouts").select("id", { count: "exact", head: true }).eq("asset_id", assetId),
  ]);
  return (maps.count ?? 0) > 0 || (handouts.count ?? 0) > 0;
}
