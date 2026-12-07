import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type * as z from "zod/v4";
import { requireUser } from "@/features/worlds/data";
import { apiKey } from "./local-key";
import { aiStatus, budgetState, costUsd, monthlyLimit, monthStart, type AiFeature, type AiStatus } from "./config";
import { systemBlocks } from "./client-blocks";

// The one way the app calls a model (F-11.01). Server only: the key never reaches the
// browser. Every call checks the switch, the feature toggle and the monthly limit,
// then records tokens and cost. Nothing here writes lore; callers turn results into
// drafts or proposals for the DM to approve.

export function currentStatus(): AiStatus {
  return aiStatus({
    ANTHROPIC_API_KEY: apiKey(),
    AI_ENABLED: process.env.AI_ENABLED,
    AI_MODEL: process.env.AI_MODEL,
    AI_MONTHLY_CAP_USD: process.env.AI_MONTHLY_CAP_USD,
  });
}

export type AiOverview = {
  status: AiStatus;
  off: string[];
  limit: number;
  myLimit: number | null;
  spent: number;
  calls: number;
  byFeature: Record<string, { calls: number; cost: number }>;
  /** False until the AI database update is pasted; AI still works but the meter is blank. */
  meter: boolean;
};

/** Switches, this month's spend and the limit, for the AI page and every call. */
export async function aiOverview(): Promise<AiOverview> {
  const status = currentStatus();
  const { supabase, user } = await requireUser();
  const [settings, usage] = await Promise.all([
    supabase.from("ai_settings").select("off, monthly_limit_usd").eq("user_id", user.id).maybeSingle(),
    supabase.from("ai_usage").select("feature, cost_usd").eq("user_id", user.id).gte("created_at", monthStart()).limit(5000),
  ]);
  const meter = !settings.error && !usage.error;
  const byFeature: AiOverview["byFeature"] = {};
  let spent = 0;
  for (const u of usage.data ?? []) {
    const c = Number(u.cost_usd) || 0;
    spent += c;
    const f = byFeature[u.feature] ?? { calls: 0, cost: 0 };
    f.calls += 1;
    f.cost += c;
    byFeature[u.feature] = f;
  }
  const myLimit = settings.data?.monthly_limit_usd != null ? Number(settings.data.monthly_limit_usd) : null;
  return {
    status,
    off: settings.data?.off ?? [],
    limit: monthlyLimit(status.cap, myLimit),
    myLimit,
    spent,
    calls: usage.data?.length ?? 0,
    byFeature,
    meter,
  };
}

/** Whether a feature can run right now, and why not if it can't. For hiding buttons. */
export async function featureReady(feature: AiFeature): Promise<{ ready: boolean; why?: string }> {
  const o = await aiOverview();
  if (!o.status.on) return { ready: false, why: o.status.reason === "no-key" ? "AI isn't set up yet." : "AI is switched off." };
  if (o.off.includes(feature)) return { ready: false, why: "This AI feature is off in AI settings." };
  if (budgetState(o.spent, o.limit) === "stop") return { ready: false, why: `This month's AI limit ($${o.limit.toFixed(2)}) is used up.` };
  return { ready: true };
}

export type AiResult<T> = { ok: true; data: T; cost: number } | { ok: false; error: string };

type Call<S extends z.ZodType> = {
  feature: AiFeature;
  campaignId?: string | null;
  /** What this button does: the job, after the shared craft guide and the campaign brief. */
  system: string;
  /** The campaign brief (brief.ts). Sent as a cached system block, so a prep sitting pays for it once. */
  brief?: string;
  prompt: string;
  schema: S;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
  /** Per-try timeout for long inputs like transcripts. Default two minutes. */
  timeoutMs?: number;
  /** Pictures sent before the prompt, base64 (a photo of handwritten notes). */
  images?: { mediaType: "image/webp" | "image/jpeg" | "image/png" | "image/gif"; data: string }[];
};

let client: Anthropic | null = null;
let clientKey: string | undefined;
function anthropic() {
  // Two retries on 429/5xx (SDK default); two minutes per try. Rebuilt if the local app's key changes.
  const key = apiKey();
  if (!client || clientKey !== key) {
    client = new Anthropic({ apiKey: key, timeout: 120_000 });
    clientKey = key;
  }
  return client;
}

/** One structured call: the model must answer in the schema's shape. */
export async function runAi<S extends z.ZodType>(call: Call<S>): Promise<AiResult<z.infer<S>>> {
  const ready = await featureReady(call.feature);
  if (!ready.ready) return { ok: false, error: ready.why ?? "AI is unavailable." };
  const status = currentStatus();
  const { supabase } = await requireUser();

  let message;
  try {
    message = await anthropic().beta.messages.parse({
      model: status.model,
      max_tokens: call.maxTokens ?? 8000,
      // If a safety check declines, the API retries on a fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      // Cache breakpoint after the brief (or after the craft guide when there is no brief):
      // the craft guide is the same for every call, and the brief is the same for every call
      // on one campaign until its notes change. The job and the request come after it.
      system: systemBlocks(call.system, call.brief),
      messages: [
        {
          role: "user",
          content: call.images?.length
            ? [
                ...call.images.map((i) => ({ type: "image" as const, source: { type: "base64" as const, media_type: i.mediaType, data: i.data } })),
                { type: "text" as const, text: call.prompt },
              ]
            : call.prompt,
        },
      ],
      output_config: { effort: call.effort ?? "medium", format: betaZodOutputFormat(call.schema) },
    }, call.timeoutMs ? { timeout: call.timeoutMs, maxRetries: 0 } : undefined);
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }

  const cost = costUsd(message.model, message.usage);
  if (process.env.AI_LOG_TOKENS) {
    const u = message.usage;
    console.info(`[ai] ${call.feature} in=${u.input_tokens} cache_write=${u.cache_creation_input_tokens ?? 0} cache_read=${u.cache_read_input_tokens ?? 0} out=${u.output_tokens} $${cost.toFixed(4)}`);
  }
  // Best effort: the meter is blank until the AI database update is pasted.
  await supabase.from("ai_usage").insert({
    feature: call.feature,
    model: message.model,
    campaign_id: call.campaignId ?? null,
    input_tokens:
      message.usage.input_tokens + (message.usage.cache_read_input_tokens ?? 0) + (message.usage.cache_creation_input_tokens ?? 0),
    output_tokens: message.usage.output_tokens,
    cost_usd: cost,
  });

  if (message.stop_reason === "refusal") return { ok: false, error: "The AI declined this request. Try wording it differently." };
  if (message.stop_reason === "max_tokens") return { ok: false, error: "The answer ran too long. Try a narrower request." };
  if (message.parsed_output == null) return { ok: false, error: "The AI's answer came back in the wrong shape. Try again." };
  return { ok: true, data: message.parsed_output as z.infer<S>, cost };
}

function friendlyError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "The Anthropic API key was rejected. Check ANTHROPIC_API_KEY in Vercel.";
  if (e instanceof Anthropic.PermissionDeniedError) return "The Anthropic key can't use this model.";
  if (e instanceof Anthropic.RateLimitError) return "Too many AI requests at once. Wait a minute and try again.";
  if (e instanceof Anthropic.BadRequestError) {
    console.error("[ai] bad request", e.message);
    return /credit|billing/i.test(e.message) ? "The Anthropic account is out of credit." : "The AI request was rejected. Try again.";
  }
  if (e instanceof Anthropic.APIConnectionError) return "Couldn't reach the AI service. Check your connection and try again.";
  if (e instanceof Anthropic.APIError) {
    console.error("[ai] api error", e.status, e.message);
    return "The AI service had a problem. Try again in a moment.";
  }
  console.error("[ai] unexpected", e);
  return "Something went wrong with the AI request.";
}
