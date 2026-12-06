"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readMapState, reduceMap } from "@/features/maps/state";
import { requireUser } from "@/features/worlds/data";
import type { Json } from "@/lib/supabase/types";
import { ROOM_STATES } from "./types";

const uuid = z.uuid();

export async function setRoomState(roomId: string, state: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("entities").update({ status: z.enum(ROOM_STATES).parse(state) }).eq("id", uuid.parse(roomId)).eq("type", "room");
  if (error) throw new Error(error.message);
}

export async function addRoom(input: { worldId: string; siteId: string; name: string; key: number }) {
  const { supabase } = await requireUser();
  const name = z.string().trim().min(1).max(200).parse(input.name);
  const key = String(z.number().int().min(0).max(9999).parse(input.key));
  const { data, error } = await supabase
    .from("entities")
    .insert({ world_id: uuid.parse(input.worldId), parent_id: uuid.parse(input.siteId), type: "room", name, status: "unexplored", fields: { key } })
    .select("id, name, summary, status")
    .single();
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${input.worldId}`, "layout");
  return { ...data, fields: { key } };
}

export async function setAlarm(siteId: string, value: string) {
  const { supabase } = await requireUser();
  const v = z.string().regex(/^\d{1,2}\/\d{1,2}$/).parse(value);
  const { data: s } = await supabase.from("entities").select("fields").eq("id", uuid.parse(siteId)).eq("type", "site").single();
  if (!s) throw new Error("Site not found");
  const fields = { ...((s.fields ?? {}) as Record<string, Json>), alarm: v };
  const { error } = await supabase.from("entities").update({ fields }).eq("id", siteId);
  if (error) throw new Error(error.message);
}

async function loadState(mapId: string, sessionId: string | null) {
  const { supabase } = await requireUser();
  const q = supabase.from("map_states").select("state, world_id").eq("map_id", mapId);
  let { data } = await (sessionId ? q.eq("session_id", sessionId) : q.is("session_id", null)).maybeSingle();
  if (!data && sessionId) ({ data } = await supabase.from("map_states").select("state, world_id").eq("map_id", mapId).is("session_id", null).maybeSingle());
  return { supabase, state: readMapState(data?.state) };
}

/** Links a battle map to the site (maps.location_id). One map per site. */
export async function linkMap(input: { siteId: string; mapId: string | null }) {
  const { supabase } = await requireUser();
  const siteId = uuid.parse(input.siteId);
  await supabase.from("maps").update({ location_id: null }).eq("location_id", siteId);
  if (!input.mapId) return null;
  const mapId = uuid.parse(input.mapId);
  const { error } = await supabase.from("maps").update({ location_id: siteId }).eq("id", mapId);
  if (error) throw new Error(error.message);
  const { state } = await loadState(mapId, null);
  return { areas: state.areas, state };
}

/** Ties a saved map area to a room, in the prep copy and every session copy of the map. */
export async function linkArea(input: { mapId: string; areaId: string; roomId: string | null }) {
  const { supabase } = await requireUser();
  const mapId = uuid.parse(input.mapId);
  const areaId = z.string().min(1).max(60).parse(input.areaId);
  const roomId = input.roomId ? uuid.parse(input.roomId) : undefined;
  const { data: rows } = await supabase.from("map_states").select("id, state").eq("map_id", mapId);
  for (const r of rows ?? []) {
    const s = readMapState(r.state);
    const next = { ...s, areas: s.areas.map((a) => (a.id === areaId ? { ...a, entityId: roomId } : roomId && a.entityId === roomId ? { ...a, entityId: undefined } : a)) };
    const { error } = await supabase.from("map_states").update({ state: next as unknown as NonNullable<Json> }).eq("id", r.id);
    if (error) throw new Error(error.message);
  }
}

/** Reveals or hides a saved area in the session's fog (what an open map page also does live). */
export async function revealArea(input: { mapId: string; sessionId: string | null; areaId: string; op: "reveal" | "hide" }) {
  const mapId = uuid.parse(input.mapId);
  const sessionId = input.sessionId ? uuid.parse(input.sessionId) : null;
  const { supabase, state } = await loadState(mapId, sessionId);
  const next = reduceMap(state, { type: "area-fog", id: z.string().min(1).max(60).parse(input.areaId), op: z.enum(["reveal", "hide"]).parse(input.op) });
  const { data: m } = await supabase.from("maps").select("world_id").eq("id", mapId).single();
  if (!m) throw new Error("Map not found");
  const { error } = await supabase
    .from("map_states")
    .upsert({ map_id: mapId, world_id: m.world_id, session_id: sessionId, state: next as unknown as NonNullable<Json> }, { onConflict: "map_id,session_id" });
  if (error) throw new Error(error.message);
}
