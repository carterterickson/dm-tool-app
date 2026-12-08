"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { readBody } from "@/features/lore/data";
import { typeDef } from "@/features/lore/registry";
import type { Json } from "@/lib/supabase/types";
import { appliedIds, applyChange, attitudeShift, logAttitude } from "./renown";

const uuid = z.uuid();

/**
 * Change a renown track (T-07.07.01) or settle a suggestion from a consequence (T-07.07.02).
 * by = 0 with a consequence dismisses the suggestion without changing the score.
 */
export async function changeRenown(input: { trackId: string; by: number; note?: string; consequenceId?: string }) {
  const trackId = uuid.parse(input.trackId);
  const by = z.number().int().min(-5).max(5).parse(input.by);
  const note = z.string().trim().max(200).parse(input.note ?? "");
  const consequenceId = input.consequenceId ? uuid.parse(input.consequenceId) : undefined;
  const { supabase } = await requireUser();
  // Read, compute, then save track and attitude in one transaction (save_renown). If someone
  // else changed the score in between, read again and retry once.
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await supabase.from("entities").select("id, name, world_id, type, fields").eq("id", trackId).eq("type", "renown").single();
    if (error) throw new Error(error.message);
    const fields = (data.fields ?? {}) as Record<string, string>;
    const track = { id: data.id, name: data.name, fields };
    // Another tab may have handled this consequence while we were retrying.
    if (consequenceId && appliedIds(track).has(consequenceId)) return { score: fields.score ?? "0", attitude: null, fields, delta: 0 };
    let next: Record<string, string>;
    if (by === 0) {
      const applied = appliedIds(track);
      if (consequenceId) applied.add(consequenceId);
      next = { applied: [...applied].join(",") };
    } else next = applyChange(track, by, note, consequenceId);
    const shift = by === 0 ? null : await attitudeChange(fields.toward, Number(fields.score) || 0, Number(next.score) || 0, note || `renown ${by > 0 ? "+" : ""}${by}`);
    const { data: saved, error: saveError } = await supabase.rpc("save_renown", {
      p_track: trackId,
      p_prev_score: fields.score ?? "",
      p_fields: { ...fields, ...next },
      ...(shift ? { p_target: shift.targetId, p_target_fields: shift.fields as unknown as Json } : {}),
    });
    if (saveError) throw new Error(saveError.message);
    if (!saved) continue;
    revalidatePath(`/w/${data.world_id}`, "layout");
    // What this save actually moved (scores clamp at -10..10), measured inside the guarded update.
    const delta = (Number(next.score ?? fields.score) || 0) - (Number(fields.score) || 0);
    return { score: next.score ?? fields.score ?? "0", attitude: shift?.to ?? null, fields: { ...fields, ...next }, delta };
  }
  throw new Error("The score changed while saving. Refresh and try again.");
}

/** The target's DM-only fields after renown crosses a band (T-01.05.06), or null when nothing moves. */
async function attitudeChange(targetId: string | undefined, before: number, after: number, why: string) {
  if (!targetId || !uuid.safeParse(targetId).success) return null;
  const { supabase } = await requireUser();
  const { data } = await supabase.from("entities").select("id, world_id, type, entity_secrets(body)").eq("id", targetId).maybeSingle();
  if (!data || !typeDef(data.type).fields.some((f) => f.key === "attitude")) return null;
  const secret = Array.isArray(data.entity_secrets) ? data.entity_secrets[0] : data.entity_secrets;
  const dm = readBody(secret?.body).fields ?? {};
  const to = attitudeShift(before, after, dm.attitude);
  if (!to) return null;
  return { targetId: data.id, worldId: data.world_id, to, fields: { ...dm, attitude: to, attitude_log: logAttitude(dm.attitude_log, dm.attitude, to, why) } };
}

/** A renown score typed into the edit form still moves the attitude when it crosses a band. */
export async function attitudeAfterEdit(targetId: string | undefined, before: number, after: number) {
  if (before === after) return null;
  return shiftAttitude(targetId, before, after, "renown set by hand");
}

/** Move the target's attitude when renown crosses a band, and log why (hand edits of the score). */
async function shiftAttitude(targetId: string | undefined, before: number, after: number, why: string) {
  const shift = await attitudeChange(targetId, before, after, why);
  if (!shift) return null;
  const { supabase } = await requireUser();
  const { data } = await supabase.from("entity_secrets").select("body").eq("entity_id", shift.targetId).maybeSingle();
  const body = readBody(data?.body);
  const { error } = await supabase
    .from("entity_secrets")
    .upsert({ entity_id: shift.targetId, world_id: shift.worldId, body: { ...body, fields: shift.fields } as NonNullable<Json> });
  if (error) throw new Error(error.message);
  return shift.to;
}
