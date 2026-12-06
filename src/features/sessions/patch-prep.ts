import "server-only";
import { requireUser } from "@/features/worlds/data";
import type { Json } from "@/lib/supabase/types";
import { readPrep, type Prep } from "./prep";

/**
 * Change only some keys of sessions.prep, in one statement (patch_session_prep), so the
 * checklist, attendance and clock saves can't overwrite each other. Before that migration
 * is applied it falls back to read, merge and write.
 */
export async function patchPrep(id: string, set: Record<string, unknown>, drop: string[] = []): Promise<Prep> {
  const { supabase } = await requireUser();
  const rpc = await supabase.rpc("patch_session_prep", { p_id: id, p_set: set as Json, p_drop: drop });
  if (!rpc.error) {
    if (rpc.data === null) throw new Error("Session not found.");
    return readPrep(rpc.data);
  }
  // PGRST202: the function isn't there yet (migration not applied).
  if (rpc.error.code !== "PGRST202") throw new Error(rpc.error.message);
  const { data: row, error: readError } = await supabase.from("sessions").select("prep").eq("id", id).single();
  if (readError) throw new Error(readError.message);
  const next: Record<string, unknown> = { ...((row.prep ?? {}) as Record<string, unknown>), ...set };
  for (const k of drop) delete next[k];
  const { error } = await supabase.from("sessions").update({ prep: next as unknown as NonNullable<Json> }).eq("id", id);
  if (error) throw new Error(error.message);
  return readPrep(next);
}
