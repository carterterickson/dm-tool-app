"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import Anthropic from "@anthropic-ai/sdk";
import { LOCAL_MODE } from "@/lib/local-mode";
import { AI_FEATURES } from "./config";
import { keyHint, looksLikeKey, writeLocalKey } from "./local-key";

const settings = z.object({
  off: z.array(z.enum(Object.keys(AI_FEATURES) as [keyof typeof AI_FEATURES, ...(keyof typeof AI_FEATURES)[]])).max(20),
  limit: z.number().positive().max(1000).nullable(),
});

/** Per-feature switches and a personal monthly limit (T-11.01.03, T-11.01.04). */
export async function saveAiSettings(raw: { off: string[]; limit: number | null }): Promise<{ ok: boolean; error?: string }> {
  const parsed = settings.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Check the limit: a number of dollars above 0." };
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("ai_settings")
    .upsert({ user_id: user.id, off: parsed.data.off, monthly_limit_usd: parsed.data.limit, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: /ai_settings/.test(error.message) ? "Paste the AI database update first (see the setup steps)." : error.message };
  revalidatePath("/ai");
  return { ok: true };
}

/**
 * Local app: save the DM's own Anthropic key after one cheap check that it works.
 * Returns only a hint of the key, never the key itself.
 */
export async function saveLocalAiKey(raw: string): Promise<{ ok: boolean; error?: string; hint?: string }> {
  if (!LOCAL_MODE) return { ok: false, error: "Only the local app stores a key here." };
  await requireUser();
  const key = String(raw ?? "").trim();
  if (!looksLikeKey(key)) return { ok: false, error: "That doesn't look like an Anthropic API key. It starts with sk-ant-." };
  try {
    await new Anthropic({ apiKey: key, timeout: 20_000, maxRetries: 0 }).models.list({ limit: 1 });
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 401 || status === 403) return { ok: false, error: "Anthropic didn't accept that key. Check it and try again." };
    return { ok: false, error: "Couldn't reach Anthropic to check the key. Check your internet and try again." };
  }
  writeLocalKey(key);
  revalidatePath("/ai");
  return { ok: true, hint: keyHint(key) ?? undefined };
}

export async function removeLocalAiKey(): Promise<{ ok: boolean }> {
  if (!LOCAL_MODE) return { ok: false };
  await requireUser();
  writeLocalKey(null);
  revalidatePath("/ai");
  return { ok: true };
}
