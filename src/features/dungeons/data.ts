import "server-only";
import { readMapState } from "@/features/maps/state";
import { requireUser } from "@/features/worlds/data";
import type { DungeonSite } from "./api";
import { sortRooms } from "./types";

const strFields = (v: unknown): Record<string, string> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => typeof x === "string")) as Record<string, string>;
};
const secretFields = (body: unknown) => strFields((body as { fields?: unknown } | null)?.fields);

/** A site with its rooms, traps, linked map and fog (for ?s=<session>, else the prep copy). */
export async function getSite(siteId: string, sessionId: string | null): Promise<DungeonSite | null> {
  const { supabase } = await requireUser();
  const { data: site } = await supabase.from("entities").select("id, world_id, name, summary, status, fields, type").eq("id", siteId).maybeSingle();
  if (!site || site.type !== "site") return null;
  const [{ data: rooms }, { data: maps }] = await Promise.all([
    supabase.from("entities").select("id, name, summary, status, fields").eq("parent_id", siteId).eq("type", "room").is("archived_at", null),
    supabase.from("maps").select("id, name, kind, location_id").eq("world_id", site.world_id).eq("kind", "battle").order("name"),
  ]);
  const ids = [site.id, ...(rooms ?? []).map((r) => r.id)];
  const { data: secrets } = await supabase.from("entity_secrets").select("entity_id, body").in("entity_id", ids);
  const dm = new Map((secrets ?? []).map((s) => [s.entity_id, secretFields(s.body)]));
  const roomRows = (rooms ?? []).map((r) => ({ id: r.id, name: r.name, summary: r.summary, status: r.status, fields: { ...strFields(r.fields), ...(dm.get(r.id) ?? {}) } }));
  const trapIds = [...new Set(roomRows.map((r) => r.fields.trap).filter((x): x is string => !!x))];
  const { data: traps } = trapIds.length ? await supabase.from("entities").select("id, name, summary, status, fields").in("id", trapIds) : { data: [] };

  const linked = (maps ?? []).find((m) => m.location_id === siteId);
  let map: DungeonSite["map"] = null;
  if (linked) {
    let { data: st } = sessionId
      ? await supabase.from("map_states").select("state").eq("map_id", linked.id).eq("session_id", sessionId).maybeSingle()
      : await supabase.from("map_states").select("state").eq("map_id", linked.id).is("session_id", null).maybeSingle();
    if (!st && sessionId) ({ data: st } = await supabase.from("map_states").select("state").eq("map_id", linked.id).is("session_id", null).maybeSingle());
    const state = readMapState(st?.state);
    map = { id: linked.id, name: linked.name, areas: state.areas, state };
  }
  return {
    id: site.id,
    worldId: site.world_id,
    name: site.name,
    summary: site.summary,
    status: site.status,
    fields: { ...strFields(site.fields), ...(dm.get(site.id) ?? {}) },
    rooms: sortRooms(roomRows),
    traps: (traps ?? []).map((t) => ({ ...t, fields: strFields(t.fields) })),
    map,
    maps: (maps ?? []).map((m) => ({ id: m.id, name: m.name })),
  };
}
