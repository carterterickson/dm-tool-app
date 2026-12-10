"use server";

import { z } from "zod";
import { campaignEncounters, monstersFor } from "@/features/encounters/data";
import type { FoeGroup, MonsterInfo } from "@/features/encounters/encounter";
import { requireUser } from "@/features/worlds/data";

export type CreatureHit = { id: string; name: string; cr: number | null; size: string | null; type: string | null; source: string; mine: boolean; summary: string };

const filters = z.object({
  q: z.string().trim().max(80).default(""),
  cr: z.enum(["", "0-1", "2-4", "5-10", "11-16", "17+"]).default(""),
  type: z.string().trim().max(30).default(""),
  /** Only books and homebrew the DM added (not the free SRD). */
  mine: z.boolean().default(false),
});

const CR: Record<string, [number, number]> = { "0-1": [0, 1], "2-4": [2, 4], "5-10": [5, 10], "11-16": [11, 16], "17+": [17, 99] };

/**
 * Monsters for the map's Add creatures drawer: by name, CR band, creature type and source.
 * RLS shows the SRD plus the DM's own books and homebrew.
 */
export async function browseCreatures(input: z.input<typeof filters>): Promise<CreatureHit[]> {
  const f = filters.parse(input);
  const { supabase } = await requireUser();
  let q = supabase
    .from("compendium_entries")
    .select("id, name, cr, size, creature_type, summary, content_sources!inner(title, kind)")
    .eq("kind", "creature")
    .order("name")
    .limit(80);
  if (f.q) q = q.ilike("name", `%${f.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  if (f.cr) q = q.gte("cr", CR[f.cr][0]).lte("cr", CR[f.cr][1]);
  if (f.type) q = q.ilike("creature_type", f.type);
  if (f.mine) q = q.neq("content_sources.kind", "srd");
  const { data, error } = await q;
  if (error) return [];
  // The same creature can sit in the library twice (a book imported again, or its index row and
  // stat block): show one row per name, source and CR (#545: three "Wight" rows).
  const seen = new Set<string>();
  const unique = (data ?? []).filter((r) => {
    const key = `${r.name.trim().toLowerCase()}|${r.content_sources?.title ?? ""}|${r.cr ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique.slice(0, 40).map((r) => ({
    id: r.id,
    name: r.name,
    cr: r.cr,
    size: r.size,
    type: r.creature_type,
    summary: r.summary,
    source: r.content_sources?.title ?? "",
    mine: r.content_sources?.kind !== "srd",
  }));
}

export type MapEncounters = { list: { id: string; name: string; groups: FoeGroup[] }[]; monsters: Record<string, MonsterInfo> };

/** The campaign's prepped encounters, to drop onto the map (D&D Beyond's "add an encounter"). */
export async function mapEncounters(campaignId: string): Promise<MapEncounters> {
  const id = z.uuid().parse(campaignId);
  const rows = (await campaignEncounters(id)).filter((e) => e.groups.length);
  const monsters = await monstersFor(rows.flatMap((e) => e.groups));
  return { list: rows.map((e) => ({ id: e.id, name: e.name, groups: e.groups })), monsters };
}
