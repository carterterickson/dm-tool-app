"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import type { ModelGenerationRow } from "@/lib/supabase/types-models";
import { tripoReady } from "./tripo/config";
import { disconnect } from "./tripo/oauth";
import { rapidService } from "./tripo/config";
import { pollWorld, queueGeneration, sendGeneration, chooseGeneration } from "./tripo/run";

// The DM's Tripo button. Every call runs on the server with the DM's own session: RLS lets only
// the world's DM read requests' secrets or write the log, and the Tripo sign-in never leaves here.

const uuid = z.uuid();
const one = z.object({
  requestId: uuid,
  service: z.enum(["tripo", "rapid"]).default("tripo"),
  preset: z.enum(["draft", "good", "best", "standard", "high", "picture"]),
  source: z.enum(["image", "text"]).default("image"),
  prompt: z.string().max(2000).optional(),
  includeHidden: z.boolean().optional(),
});

type Result = { ok: true; tries: ModelGenerationRow[] } | { ok: false; error: string };

function refresh(worldId: string, requestIds: string[]) {
  revalidatePath(`/w/${worldId}/assets/models`);
  for (const id of requestIds) revalidatePath(`/w/${worldId}/assets/models/${id}`);
}

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

/** "Generate" on one request (Tripo or Rapid Assets): logs the try and sends it straight away. */
export async function generateWithTripo(input: z.input<typeof one>): Promise<Result> {
  if (!tripoReady()) return { ok: false, error: "Tripo isn't set up on the server yet." };
  const p = one.parse(input);
  const { supabase, user } = await requireUser();
  try {
    const gen = await queueGeneration(supabase, p);
    const sent = await sendGeneration(supabase, user.id, gen);
    refresh(gen.world_id, [gen.request_id]);
    return sent.status === "failed" ? { ok: false, error: sent.error || "It wasn't taken. Try again." } : { ok: true, tries: [sent] };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** Ticked requests on the build list, each with its own preset. Sent one at a time by the poll. */
export async function generateManyWithTripo(input: { worldId: string; items: { requestId: string; preset: string }[] }): Promise<Result> {
  if (!tripoReady()) return { ok: false, error: "Tripo isn't set up on the server yet." };
  const worldId = uuid.parse(input.worldId);
  const items = z.array(z.object({ requestId: uuid, preset: z.enum(["draft", "good", "best", "picture"]) })).min(1).max(20).parse(input.items);
  const { supabase, user } = await requireUser();
  const tries: ModelGenerationRow[] = [];
  const errors: string[] = [];
  for (const it of items) {
    try {
      const g = await queueGeneration(supabase, { requestId: it.requestId, preset: it.preset, source: "image", service: it.preset === "picture" ? "rapid" : "tripo" });
      if (g.world_id !== worldId) throw new Error("Wrong world");
      tries.push(g);
    } catch (e) {
      errors.push(message(e));
    }
  }
  try {
    if (tries.length) await pollWorld(supabase, user.id, worldId);
  } catch (e) {
    errors.push(message(e));
  }
  refresh(worldId, tries.map((t) => t.request_id));
  if (!tries.length) return { ok: false, error: errors.join(" ") || "Nothing was sent." };
  return { ok: true, tries };
}

/** The page asks every few seconds while Tripo is working. Returns what's still going. */
export async function pollTripo(input: { worldId: string }): Promise<{ ok: true; active: ModelGenerationRow[] } | { ok: false; error: string }> {
  const worldId = uuid.parse(input.worldId);
  const { supabase, user } = await requireUser();
  try {
    const active = await pollWorld(supabase, user.id, worldId);
    return { ok: true, active };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

/** "Use this one" on a later try. */
export async function pickTripoTry(input: { id: string }) {
  const { supabase } = await requireUser();
  const req = await chooseGeneration(supabase, uuid.parse(input.id));
  refresh(req.world_id, []);
  revalidatePath(`/w/${req.world_id}/assets/models`, "layout");
}

/** Forget the Tripo sign-in. */
export async function disconnectTripo() {
  const { supabase, user } = await requireUser();
  await disconnect(supabase, user.id);
  revalidatePath("/", "layout");
}

/** Forget the Rapid Assets sign-in. */
export async function disconnectRapid() {
  const { supabase, user } = await requireUser();
  await disconnect(supabase, user.id, rapidService());
  revalidatePath("/", "layout");
}
