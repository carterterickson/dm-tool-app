"use server";

import { z } from "zod";
import type { CombatState } from "@/features/combat/combat";
import { requireUser } from "@/features/worlds/data";
import type { CompendiumKind, Json } from "@/lib/supabase/types";

const uuid = z.uuid();

type CompendiumHit = { id: string; kind: CompendiumKind; name: string; summary: string; cr: number | null; source_key: string };

/** Monsters, spells, items and conditions by name (T-05.02.04). RLS shows SRD + Carter's own books. */
export async function searchRules(q: string, kinds?: CompendiumKind[]): Promise<CompendiumHit[]> {
  const query = z.string().trim().max(100).parse(q);
  if (!query) return [];
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("search_compendium", { q: query, kinds, max_results: 12 });
  if (error) return [];
  return data ?? [];
}

export async function getRule(id: string): Promise<{ id: string; kind: string; name: string; data: Record<string, unknown>; source: string } | null> {
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("compendium_entries")
    .select("id, kind, name, data, content_sources(title)")
    .eq("id", uuid.parse(id))
    .maybeSingle();
  if (!data) return null;
  return { id: data.id, kind: data.kind, name: data.name, data: data.data as Record<string, unknown>, source: data.content_sources?.title ?? "" };
}

/** Autosave the tracker (one JSON document per fight). Returns the combat id. */
export async function saveCombat(input: { sessionId: string; combatId?: string; state: CombatState; active?: boolean }) {
  const sessionId = uuid.parse(input.sessionId);
  const { supabase } = await requireUser();
  const state = { ...input.state, log: input.state.log.slice(-300) } as unknown as NonNullable<Json>;
  if (input.combatId) {
    const { error } = await supabase
      .from("combats")
      .update({ state, active: input.active ?? true })
      .eq("id", uuid.parse(input.combatId));
    if (error) throw new Error(error.message);
    return input.combatId;
  }
  const { data: s } = await supabase.from("sessions").select("campaign_id").eq("id", sessionId).single();
  if (!s) throw new Error("Session not found");
  const { data, error } = await supabase
    .from("combats")
    .insert({ session_id: sessionId, campaign_id: s.campaign_id, state, active: input.active ?? true })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}
