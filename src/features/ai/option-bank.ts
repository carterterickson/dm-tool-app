"use server";

import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { bankSpot, sameOption } from "./option-bank-key";

// Saved AI options (review #500). Every option the AI suggests is kept per world and spot; the
// option lists show them first when the same thing is asked again. If the ai_options table isn't
// there yet (SQL not run), everything here quietly does nothing.

const ask = z.object({
  worldId: z.uuid(),
  kind: z.string().max(300),
  name: z.string().max(200).default(""),
  bank: z.string().max(300).optional(),
  ask: z.array(z.object({ key: z.string().max(120) })).min(1).max(20),
});
export type BankInput = z.input<typeof ask>;
export type SavedOption = { text: string; used: boolean };

/** Keeps new options (server side, right after the AI answers). Skips ones already saved. */
export async function rememberOptions(raw: BankInput, options: Record<string, string[]>): Promise<void> {
  const p = ask.safeParse(raw);
  if (!p.success) return;
  const { supabase } = await requireUser();
  for (const [key, list] of Object.entries(options)) {
    const spot = bankSpot(p.data, key);
    const { data, error } = await supabase.from("ai_options").select("text").eq("world_id", p.data.worldId).eq("spot", spot).limit(500);
    if (error) return;
    const have = (data ?? []).map((r) => r.text);
    const rows = list.filter((t, i) => t.trim() && !have.some((h) => sameOption(h, t)) && list.findIndex((x) => sameOption(x, t)) === i).map((text) => ({ world_id: p.data.worldId, spot, text: text.slice(0, 4000) }));
    if (rows.length) await supabase.from("ai_options").insert(rows);
  }
}

/** Options saved for the first field of an ask, newest first. Empty when there are none (or no table). */
export async function savedOptions(raw: BankInput): Promise<SavedOption[]> {
  const p = ask.safeParse(raw);
  if (!p.success) return [];
  const { supabase } = await requireUser();
  const spot = bankSpot(p.data, p.data.ask[0].key);
  const { data, error } = await supabase.from("ai_options").select("text, used_at").eq("world_id", p.data.worldId).eq("spot", spot).order("created_at", { ascending: false }).limit(60);
  if (error || !data) return [];
  return data.map((r) => ({ text: r.text, used: !!r.used_at }));
}

/** Marks an option as used; an edited version is saved as its own option. */
export async function markOptionUsed(raw: BankInput, text: string): Promise<void> {
  const p = ask.safeParse(raw);
  const t = text.trim().slice(0, 4000);
  if (!p.success || !t) return;
  const { supabase } = await requireUser();
  const spot = bankSpot(p.data, p.data.ask[0].key);
  const { data, error } = await supabase.from("ai_options").select("id, text").eq("world_id", p.data.worldId).eq("spot", spot).limit(500);
  if (error) return;
  const hit = (data ?? []).find((r) => sameOption(r.text, t));
  const now = new Date().toISOString();
  if (hit) await supabase.from("ai_options").update({ used_at: now }).eq("id", hit.id);
  else await supabase.from("ai_options").insert({ world_id: p.data.worldId, spot, text: t, used_at: now });
}
