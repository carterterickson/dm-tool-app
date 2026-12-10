import "server-only";
import { requireUser } from "@/features/worlds/data";
import { readGrid } from "@/features/maps/geometry";
import { readMapState, type MapState } from "@/features/maps/state";
import { readFeatures } from "@/features/maps/world";
import type { MapRecord } from "@/features/maps/api";
import type { AssetRow, LinkRole } from "./api";

const HOUR = 3600;

type Supabase = Awaited<ReturnType<typeof requireUser>>["supabase"];

async function sign(supabase: Supabase, paths: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return new Map();
  const { data } = await supabase.storage.from("assets").createSignedUrls(unique, HOUR);
  return new Map((data ?? []).flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl] as [string, string]] : [])));
}

/** Every asset in a world, newest first, with signed URLs and entity links. */
export async function listAssets(worldId: string): Promise<AssetRow[]> {
  const { supabase } = await requireUser();
  // All reads at once, then names and signed links together: two round trips instead of five.
  const [{ data, error }, { data: links }, { data: onMaps }, { data: onHandouts }, { data: models }] = await Promise.all([
    supabase.from("assets").select("*").eq("world_id", worldId).order("created_at", { ascending: false }).limit(1000),
    supabase.from("asset_links").select("asset_id, entity_id, role").eq("world_id", worldId),
    supabase.from("maps").select("id, name, asset_id").eq("world_id", worldId).not("asset_id", "is", null),
    supabase.from("handouts").select("id, title, asset_id").eq("world_id", worldId).not("asset_id", "is", null),
    supabase.from("model_requests").select("model_asset_id, render_asset_id").eq("world_id", worldId).not("model_asset_id", "is", null).not("render_asset_id", "is", null),
  ]);
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  const ids = [...new Set((links ?? []).map((l) => l.entity_id))];
  const [{ data: ents }, urls] = await Promise.all([
    ids.length ? supabase.from("entities").select("id, name").in("id", ids) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    sign(supabase, rows.flatMap((r) => [r.path, r.thumb_path ?? ""])),
  ]);
  const names = new Map((ents ?? []).map((e) => [e.id, e.name]));
  // A .glb has no picture of its own: its card shows the render that came with it.
  const pathOf = new Map(rows.map((r) => [r.id, r.thumb_path ?? r.path]));
  const renderOf = new Map((models ?? []).map((m) => [m.model_asset_id!, pathOf.get(m.render_asset_id!) ?? ""]));
  const usedIn = (id: string) => [
    ...(links ?? []).filter((l) => l.asset_id === id).map((l) => ({ label: `${names.get(l.entity_id) ?? "Lore"} · ${l.role}`, href: `/w/${worldId}/lore/${l.entity_id}` })),
    ...(onMaps ?? []).filter((m) => m.asset_id === id).map((m) => ({ label: `Map · ${m.name}`, href: `/w/${worldId}/maps/${m.id}` })),
    ...(onHandouts ?? []).filter((h) => h.asset_id === id).map((h) => ({ label: `Handout · ${h.title || "Untitled"}`, href: `/w/${worldId}/handouts` })),
  ];
  return rows.map((r) => ({
    usedIn: usedIn(r.id),
    id: r.id,
    kind: r.kind,
    name: r.name,
    mime: r.mime,
    bytes: r.bytes,
    width: r.width,
    height: r.height,
    folder: r.folder,
    tags: r.tags,
    license: r.license,
    source: r.source,
    created_at: r.created_at,
    url: urls.get(r.path) ?? null,
    thumbUrl: urls.get(renderOf.get(r.id) ?? "") || (r.thumb_path && urls.get(r.thumb_path)) || urls.get(r.path) || null,
    links: (links ?? [])
      .filter((l) => l.asset_id === r.id)
      .map((l) => ({ entityId: l.entity_id, name: names.get(l.entity_id) ?? "Unknown", role: l.role as LinkRole })),
  }));
}

/** Library shelf: assets tagged "library" in your other worlds (RLS keeps it to worlds you run). */
export async function listLibrary(worldId: string): Promise<AssetRow[]> {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("assets").select("*").contains("tags", ["library"]).neq("world_id", worldId).order("created_at", { ascending: false }).limit(300);
  const rows = data ?? [];
  if (!rows.length) return [];
  const { data: worlds } = await supabase.from("worlds").select("id, name").in("id", [...new Set(rows.map((r) => r.world_id))]);
  const wname = new Map((worlds ?? []).map((w) => [w.id, w.name]));
  const urls = await sign(supabase, rows.flatMap((r) => [r.path, r.thumb_path ?? ""]));
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    name: r.name,
    mime: r.mime,
    bytes: r.bytes,
    width: r.width,
    height: r.height,
    folder: r.folder,
    tags: r.tags,
    license: r.license,
    source: r.source,
    created_at: r.created_at,
    url: urls.get(r.path) ?? null,
    thumbUrl: (r.thumb_path && urls.get(r.thumb_path)) || urls.get(r.path) || null,
    links: [],
    world: wname.get(r.world_id) ?? "Another world",
  }));
}

export async function assetUsage(): Promise<{ bytes: number; files: number }> {
  const { supabase } = await requireUser();
  const { data } = await supabase.rpc("asset_usage");
  return { bytes: Number(data?.[0]?.bytes ?? 0), files: Number(data?.[0]?.files ?? 0) };
}

export type MapCard = { id: string; name: string; kind: string; tags: string[]; thumbUrl: string | null; updated_at: string; scale: string | null; parentId: string | null };

export async function listMaps(worldId: string): Promise<MapCard[]> {
  const { supabase } = await requireUser();
  // Each map's picture paths come along with it (one round trip instead of two).
  const { data, error } = await supabase.from("maps").select("id, name, kind, tags, asset_id, updated_at, grid, parent_id, features, asset:assets(id, path, thumb_path)").eq("world_id", worldId).order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  const assets = (data ?? []).flatMap((m) => {
    const a = Array.isArray(m.asset) ? m.asset[0] : m.asset;
    return a ? [a] : [];
  });
  const byId = new Map((assets ?? []).map((a) => [a.id, a]));
  const urls = await sign(supabase, (assets ?? []).map((a) => a.thumb_path ?? a.path));
  // A pin on a bigger map that opens this one also files it inside that map.
  const pinnedIn = new Map<string, string>();
  for (const m of data ?? [])
    for (const f of readFeatures(m.features)) if (f.kind === "pin" && f.childMapId && !pinnedIn.has(f.childMapId)) pinnedIn.set(f.childMapId, m.id);
  return (data ?? []).map((m) => {
    const a = m.asset_id ? byId.get(m.asset_id) : undefined;
    return { id: m.id, name: m.name, kind: m.kind, tags: m.tags, updated_at: m.updated_at, scale: readGrid(m.grid).scale ?? null, parentId: m.parent_id ?? pinnedIn.get(m.id) ?? null, thumbUrl: a ? urls.get(a.thumb_path ?? a.path) ?? null : null };
  });
}

/**
 * The picture behind the campaign home title: the world's main map (a world or region map that sits
 * inside no other map), newest first. Null when the world has no map picture yet.
 */
export async function worldCover(worldId: string): Promise<{ src: string; mapId: string; name: string } | null> {
  const { supabase } = await requireUser();
  // The picture's path comes along with the map (one round trip instead of two).
  const { data } = await supabase.from("maps").select("id, name, kind, asset_id, parent_id, updated_at, asset:assets(path)").eq("world_id", worldId).not("asset_id", "is", null).order("updated_at", { ascending: false });
  const rank = (m: { kind: string; parent_id: string | null }) => (m.kind === "world" ? 0 : m.kind === "region" ? 1 : 2) + (m.parent_id ? 3 : 0);
  const pick = [...(data ?? [])].sort((a, b) => rank(a) - rank(b))[0];
  if (!pick?.asset_id || rank(pick) > 1) return null;
  const a = Array.isArray(pick.asset) ? pick.asset[0] : pick.asset;
  if (!a) return null;
  const { data: s } = await supabase.storage.from("assets").createSignedUrl(a.path, 12 * HOUR);
  return s?.signedUrl ? { src: s.signedUrl, mapId: pick.id, name: pick.name } : null;
}

/** The Run cockpit for a session, so a map opened mid-session leads back to it. */
export async function runHref(sessionId: string): Promise<string | null> {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("sessions").select("id, campaign_id").eq("id", sessionId).maybeSingle();
  if (!data) return null;
  const { data: c } = await supabase.from("campaigns").select("world_id").eq("id", data.campaign_id).maybeSingle();
  return c ? `/w/${c.world_id}/c/${data.campaign_id}/s/${data.id}/run` : null;
}

/** A map with its image (signed for 12 hours, enough for a session) and saved tokens/fog. */
export async function getMap(mapId: string, sessionId: string | null): Promise<{ map: MapRecord; state: MapState } | null> {
  const { supabase } = await requireUser();
  const { data: m } = await supabase.from("maps").select("*").eq("id", mapId).maybeSingle();
  if (!m) return null;
  let image: MapRecord["image"] = null;
  if (m.asset_id) {
    const { data: a } = await supabase.from("assets").select("path, width, height").eq("id", m.asset_id).maybeSingle();
    if (a) {
      const { data: s } = await supabase.storage.from("assets").createSignedUrl(a.path, 12 * HOUR);
      if (s?.signedUrl) image = { src: s.signedUrl, width: a.width ?? 2000, height: a.height ?? 2000 };
    }
  }
  let q = supabase.from("map_states").select("state").eq("map_id", mapId);
  q = sessionId ? q.eq("session_id", sessionId) : q.is("session_id", null);
  let { data: st } = await q.maybeSingle();
  // A new session starts from the prep copy (fog and tokens placed during prep).
  if (!st && sessionId) ({ data: st } = await supabase.from("map_states").select("state").eq("map_id", mapId).is("session_id", null).maybeSingle());
  return {
    map: { id: m.id, worldId: m.world_id, name: m.name, kind: m.kind, grid: readGrid(m.grid), tags: m.tags, notes: m.notes, parentId: m.parent_id, features: readFeatures(m.features), image },
    state: readMapState(st?.state),
  };
}

/** Token and portrait art for a map page: linked tokens/portraits plus anything tagged "token". */
export async function tokenArt(worldId: string): Promise<{ assetId: string; entityId?: string; name: string; src: string; role: "token" | "portrait" }[]> {
  const { supabase } = await requireUser();
  const [{ data: links }, { data: tagged }] = await Promise.all([
    supabase.from("asset_links").select("asset_id, entity_id, role").eq("world_id", worldId).in("role", ["token", "portrait"]),
    supabase.from("assets").select("id, name, path, thumb_path").eq("world_id", worldId).contains("tags", ["token"]).limit(200),
  ]);
  const ids = [...new Set([...(links ?? []).map((l) => l.asset_id), ...(tagged ?? []).map((a) => a.id)])];
  if (!ids.length) return [];
  const [{ data: assets }, { data: ents }] = await Promise.all([
    supabase.from("assets").select("id, name, path, thumb_path").in("id", ids),
    supabase.from("entities").select("id, name").in("id", [...new Set((links ?? []).map((l) => l.entity_id))]),
  ]);
  const names = new Map((ents ?? []).map((e) => [e.id, e.name]));
  const byId = new Map((assets ?? []).map((a) => [a.id, a]));
  const { data: signed } = await supabase.storage.from("assets").createSignedUrls((assets ?? []).map((a) => a.thumb_path ?? a.path), 12 * HOUR);
  const url = new Map((signed ?? []).flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl] as [string, string]] : [])));
  const out: { assetId: string; entityId?: string; name: string; src: string; role: "token" | "portrait" }[] = [];
  for (const l of links ?? []) {
    const a = byId.get(l.asset_id);
    const src = a && url.get(a.thumb_path ?? a.path);
    if (a && src) out.push({ assetId: a.id, entityId: l.entity_id, name: names.get(l.entity_id) ?? a.name, src, role: l.role as "token" | "portrait" });
  }
  for (const a of tagged ?? []) {
    const src = url.get(a.thumb_path ?? a.path);
    if (src && !out.some((o) => o.assetId === a.id)) out.push({ assetId: a.id, name: a.name, src, role: "token" });
  }
  return out;
}

export async function listHandouts(worldId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("handouts").select("*").eq("world_id", worldId).order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((h) => ({ id: h.id, title: h.title, style: h.style, body: h.body, assetId: h.asset_id, clueId: h.clue_id, revealedAt: h.revealed_at }));
}

/** Images for pickers (handouts), signed for 12 hours. */
export async function imageChoices(worldId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("assets").select("id, name, path").eq("world_id", worldId).eq("kind", "image").order("created_at", { ascending: false }).limit(300);
  const urls = await sign(supabase, (data ?? []).map((a) => a.path));
  return (data ?? []).flatMap((a) => (urls.get(a.path) ? [{ id: a.id, name: a.name, src: urls.get(a.path)! }] : []));
}

/**
 * Every entity's portrait in a world, as small signed thumbnails keyed by entity id.
 * Feeds the Lore cards and gallery so a page with art shows it in the list too.
 */
export async function worldPortraits(worldId: string): Promise<Record<string, string>> {
  const { supabase } = await requireUser();
  // The pictures' paths come along with the links (one round trip instead of two).
  const { data: links } = await supabase.from("asset_links").select("asset_id, entity_id, asset:assets(path, thumb_path)").eq("world_id", worldId).eq("role", "portrait").limit(1000);
  if (!links?.length) return {};
  const byId = new Map(
    links.flatMap((l) => {
      const a = Array.isArray(l.asset) ? l.asset[0] : l.asset;
      return a ? [[l.asset_id, a.thumb_path ?? a.path] as const] : [];
    }),
  );
  const urls = await sign(supabase, [...byId.values()]);
  const out: Record<string, string> = {};
  for (const l of links) {
    const src = urls.get(byId.get(l.asset_id) ?? "");
    if (src && !out[l.entity_id]) out[l.entity_id] = src;
  }
  return out;
}

/** The image linked to an entity as its portrait, signed for an hour. Null when none is linked. */
export async function entityPortrait(entityId: string): Promise<string | null> {
  return (await entityPortraitInfo(entityId))?.url ?? null;
}

/** The banner picture with its framing (crop panel, card #423): where it sits in the frame, and whether an AI picture still asks to be framed. */
export type PortraitInfo = { url: string; assetId: string; focusY: number | null; askToFrame: boolean };

export async function entityPortraitInfo(entityId: string): Promise<PortraitInfo | null> {
  const { supabase } = await requireUser();
  const { data: link } = await supabase.from("asset_links").select("asset_id").eq("entity_id", entityId).eq("role", "portrait").limit(1).maybeSingle();
  if (!link) return null;
  const { data: asset } = await supabase.from("assets").select("path, tags").eq("id", link.asset_id).maybeSingle();
  if (!asset) return null;
  const urls = await sign(supabase, [asset.path]);
  const url = urls.get(asset.path);
  if (!url) return null;
  // Read on its own, so a database without the focus_y column still shows the picture.
  const { data: f, error } = await supabase.from("assets").select("focus_y").eq("id", link.asset_id).maybeSingle();
  const focusY = error ? null : (f?.focus_y ?? null);
  return { url, assetId: link.asset_id, focusY, askToFrame: !error && focusY === null && (asset.tags ?? []).includes("ai") };
}
