import "server-only";
import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { PICTURE_PROMPT_MAX } from "./tripo-prompt";

// A picture prompt over 2,000 characters is condensed by Claude to fit, keeping every key detail
// (Carter, Dec 9). Shorter prompts pass through untouched. Without AI the prompt is cut at a
// sentence end, and the DM sees which.

const answer = z.object({ prompt: z.string() });

const SYSTEM = `You shorten prompts for an image generator. Keep every concrete visual detail: who or what it is, body, face, hair, clothes, gear and which hand, colours, materials, wear, pose, light, and anything marked "Not:". Drop filler words, repeats and anything that isn't visible. Keep the first sentence's framing (full body, action pose). Plain comma-separated phrases are fine. Answer with the shortened prompt only.`;

export type Condensed = { prompt: string; how: "as-is" | "ai" | "cut" };

const cut = (p: string, max: number) => {
  const s = p.slice(0, max);
  const end = s.lastIndexOf(". ");
  return end > max * 0.6 ? s.slice(0, end + 1) : s;
};

export async function condensePrompt(prompt: string, max = PICTURE_PROMPT_MAX): Promise<Condensed> {
  if (prompt.length <= max) return { prompt, how: "as-is" };
  const res = await runAi({
    feature: "picture",
    system: SYSTEM,
    prompt: `Shorten this to at most ${max - 100} characters:\n\n${prompt}`,
    schema: answer,
    effort: "low",
    maxTokens: 2000,
  }).catch(() => null);
  const text = res?.ok ? res.data.prompt.replace(/\s+/g, " ").trim() : "";
  if (text.length >= 40 && text.length <= max) return { prompt: text, how: "ai" };
  return { prompt: cut(prompt, max), how: "cut" };
}
