import "server-only";
import { campaignSources } from "@/features/ai/data";
import { STORY_TYPES } from "@/features/lore/registry";
import { mentionedIn } from "@/features/worldbuilding/health";
import { requireUser } from "@/features/worlds/data";
import { rankNpcs, type NpcOption } from "./npc-cards";

const PLOT_TYPES = new Set(STORY_TYPES.map((t) => t.key).filter((k) => k !== "pc"));

/** NPCs for the prep NPC-card step, suggested ones first (DM only: RLS limits every read). */
export async function npcCardOptions(worldId: string, campaignId: string, sessionNumber: number): Promise<NpcOption[]> {
  const { supabase } = await requireUser();
  const [sources, links, sessions] = await Promise.all([
    campaignSources(worldId, campaignId),
    supabase.from("entity_links").select("source_id, target_id").eq("world_id", worldId).limit(20000),
    supabase.from("sessions").select("id, number, status, prep").eq("campaign_id", campaignId).order("number", { ascending: false }).limit(500),
  ]);
  const npcs = sources.entities.filter((e) => e.type === "npc" && e.status !== "dead");
  const npcIds = new Set(npcs.map((n) => n.id));
  const byId = new Map(sources.entities.map((e) => [e.id, e]));
  const rows = sessions.data ?? [];

  const named = (ev: { entity_id: string | null; text: string }) => [...(ev.entity_id ? [ev.entity_id] : []), ...mentionedIn(ev.text)].filter((id) => npcIds.has(id));
  const recent = rows
    .filter((s) => s.number < sessionNumber && (s.status === "played" || s.status === "live"))
    .slice(0, 3)
    .map((s) => ({ number: s.number, ids: [...new Set(sources.events.filter((e) => e.session_id === s.id).flatMap(named))] }));

  const planned = new Set<string>();
  for (const s of rows) if (s.number >= sessionNumber && s.status !== "played") for (const id of mentionedIn(s.prep)) if (npcIds.has(id)) planned.add(id);

  const plotLinks = new Map<string, string[]>();
  const weight = new Map<string, number>();
  const bump = (id: string) => weight.set(id, (weight.get(id) ?? 0) + 1);
  for (const l of links.data ?? []) {
    for (const [npc, other] of [[l.target_id, l.source_id], [l.source_id, l.target_id]]) {
      if (!npcIds.has(npc)) continue;
      bump(npc);
      const o = byId.get(other);
      if (o && PLOT_TYPES.has(o.type)) plotLinks.set(npc, [...new Set([...(plotLinks.get(npc) ?? []), o.name])]);
    }
  }
  for (const ev of sources.events) for (const id of named(ev)) bump(id);

  return rankNpcs({
    npcs: npcs.map((n) => ({ id: n.id, name: n.name, summary: n.summary, fields: { ...n.fields, ...n.dmFields } })),
    recent,
    planned,
    plotLinks,
    weight,
  });
}
