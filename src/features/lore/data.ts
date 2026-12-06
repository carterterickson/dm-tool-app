import "server-only";
import { requireUser } from "@/features/worlds/data";
import type { Json } from "@/lib/supabase/types";

export type IndexEntry = {
  id: string;
  name: string;
  type: string;
  aliases: string[];
  tags: string[];
  summary: string;
  status: string;
  campaign_id: string | null;
};

export type EntityBody = { md?: string; fields?: Record<string, string> };

export function readBody(body: Json | null | undefined): EntityBody {
  if (!body || typeof body !== "object" || Array.isArray(body)) return {};
  const b = body as Record<string, Json>;
  const fields: Record<string, string> = {};
  if (b.fields && typeof b.fields === "object" && !Array.isArray(b.fields)) {
    for (const [k, v] of Object.entries(b.fields)) if (typeof v === "string") fields[k] = v;
  }
  return { md: typeof b.md === "string" ? b.md : "", fields };
}

export function entityHref(worldId: string, id: string) {
  return `/w/${worldId}/lore/${id}`;
}

/** Light index of every live entity in a world: search, @-mentions, link resolving. */
export async function entityIndex(worldId: string): Promise<IndexEntry[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("entities")
    .select("id, name, type, aliases, tags, summary, status, campaign_id")
    .eq("world_id", worldId)
    .is("archived_at", null)
    .order("name")
    .limit(5000);
  if (error) throw new Error(error.message);
  return data;
}

export async function listEntities(
  worldId: string,
  filter: { type?: string; tag?: string; campaignId?: string; types?: string[] } = {},
) {
  const { supabase } = await requireUser();
  let q = supabase
    .from("entities")
    .select("id, name, type, summary, tags, aliases, status, fields, campaign_id, updated_at, created_at")
    .eq("world_id", worldId)
    .is("archived_at", null);
  if (filter.type) q = q.eq("type", filter.type);
  if (filter.types) q = q.in("type", filter.types);
  if (filter.tag) q = q.contains("tags", [filter.tag]);
  if (filter.campaignId) q = q.eq("campaign_id", filter.campaignId);
  const { data, error } = await q.order("updated_at", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return data;
}

export async function getEntity(id: string) {
  const { supabase } = await requireUser();
  const { data: entity, error } = await supabase
    .from("entities")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!entity) return null;

  const [secret, backlinks, parent, children, appearances, everySession, logged] = await Promise.all([
    supabase.from("entity_secrets").select("body").eq("entity_id", id).maybeSingle(),
    supabase
      .from("entity_links")
      .select("context, dm_only, source:entities!entity_links_source_id_fkey(id, name, type)")
      .eq("target_id", id),
    entity.parent_id
      ? supabase.from("entities").select("id, name, type").eq("id", entity.parent_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("entities").select("id, name, type").eq("parent_id", id).is("archived_at", null).order("name"),
    supabase
      .from("session_events")
      .select("kind, text, created_at, session:sessions(id, number, title, campaign_id)")
      .eq("entity_id", id)
      .order("created_at", { ascending: false })
      .limit(50),
    // Every session it showed up in (not just the latest 50 events), for "First seen" in the infobox.
    supabase
      .from("session_events")
      .select("created_at, session:sessions(id, number, title, play_date, started_at)")
      .eq("entity_id", id)
      .limit(5000),
    // Sessions marked in the Remember log ("met", "visited"...) count too.
    supabase
      .from("appearances")
      .select("created_at, session:sessions(id, number, title, play_date, started_at)")
      .eq("entity_id", id)
      .limit(5000),
  ]);
  // Earliest moment per session, then time order across campaigns (numbers restart per campaign).
  const firstAt = new Map<string, { s: { id: string; number: number; title: string }; t: number }>();
  for (const r of [...(everySession.data ?? []), ...(logged.data ?? [])]) {
    if (!r.session) continue;
    const { id: sid, number, title, play_date, started_at } = r.session;
    const t = Math.min(...[r.created_at, started_at, play_date].filter(Boolean).map((d) => Date.parse(d as string)));
    const had = firstAt.get(sid);
    if (!had || t < had.t) firstAt.set(sid, { s: { id: sid, number, title }, t });
  }
  const sessionsSeen = [...firstAt.values()].sort((a, b) => a.t - b.t || a.s.number - b.s.number).map((x) => x.s);

  return {
    entity,
    open: readBody(entity.body),
    dm: readBody(secret.data?.body),
    backlinks: (backlinks.data ?? []).flatMap((l) =>
      l.source ? [{ ...l.source, context: l.context, dm_only: l.dm_only }] : [],
    ),
    parent: parent.data,
    children: children.data ?? [],
    appearances: appearances.data ?? [],
    sessionsSeen,
  };
}

/** Distinct tags used in a world, most used first. */
export function tagCounts(rows: { tags: string[] }[]) {
  const counts = new Map<string, number>();
  for (const r of rows) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export type EmbeddedStat = { id: string; name: string; data: Record<string, unknown>; source: string };

/**
 * Compendium creatures for stat-block embeds (T-01.03.06), keyed by lowercase name. Looks up
 * at most 6 names; a name with no exact (case-insensitive) match is left out.
 */
export async function statBlocksByName(names: string[]): Promise<Record<string, EmbeddedStat>> {
  const wanted = [...new Set(names.map((n) => n.trim()).filter(Boolean))].slice(0, 6);
  if (!wanted.length) return {};
  const { supabase } = await requireUser();
  const hits = await Promise.all(
    wanted.map(async (name) => {
      const { data } = await supabase.rpc("search_compendium", { q: name, kinds: ["creature"], max_results: 5 });
      return (data ?? []).find((h) => h.name.toLowerCase() === name.toLowerCase());
    }),
  );
  const ids = hits.filter((h) => !!h).map((h) => h.id);
  if (!ids.length) return {};
  const { data } = await supabase.from("compendium_entries").select("id, name, data, content_sources(title)").in("id", ids);
  const out: Record<string, EmbeddedStat> = {};
  for (const r of data ?? []) {
    out[r.name.toLowerCase()] = { id: r.id, name: r.name, data: r.data as Record<string, unknown>, source: r.content_sources?.title ?? "" };
  }
  return out;
}
