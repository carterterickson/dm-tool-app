import "server-only";
import { requireUser } from "@/features/worlds/data";
import { cultureNames } from "@/features/worldbuilding/names";
import type { CultureSample } from "./generators";
import { SUGGEST } from "./plan";

/**
 * What the add flow and the full form need beyond the index: the world's cultures (their
 * sample names feed the name generator) and values the DM typed before for suggested fields,
 * such as a custom NPC role, keyed "npc.role".
 */
export async function addFlowData(worldId: string): Promise<{ cultures: CultureSample[]; known: Record<string, string[]> }> {
  const { supabase } = await requireUser();
  const types = ["culture", ...Object.keys(SUGGEST)];
  const { data, error } = await supabase.from("entities").select("id, type, name, fields").eq("world_id", worldId).in("type", types).is("archived_at", null).limit(3000);
  if (error) throw new Error(error.message);
  const cultures: CultureSample[] = [];
  const known: Record<string, string[]> = {};
  for (const e of data ?? []) {
    const fields = (e.fields && typeof e.fields === "object" && !Array.isArray(e.fields) ? e.fields : {}) as Record<string, unknown>;
    if (e.type === "culture") {
      const n = cultureNames(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, typeof v === "string" ? v : ""])));
      if (n.given.length) cultures.push({ id: e.id, name: e.name, given: n.given, family: n.family });
      continue;
    }
    for (const key of Object.keys(SUGGEST[e.type] ?? {})) {
      const v = fields[key];
      if (typeof v !== "string" || !v.trim()) continue;
      for (const part of v.split(",")) {
        const val = part.trim().slice(0, 60);
        if (val) (known[`${e.type}.${key}`] ??= []).push(val);
      }
    }
  }
  for (const k of Object.keys(known)) known[k] = [...new Map(known[k].map((v) => [v.toLowerCase(), v])).values()].sort((a, b) => a.localeCompare(b));
  return { cultures, known };
}
