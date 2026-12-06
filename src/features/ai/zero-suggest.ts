"use server";

import { z } from "zod";
import { runAi } from "./client";
import { dmWorld } from "./data";
import { ZERO_KINDS, zeroNeeds, zeroPrompt } from "./zero-suggest-kinds";

const SYSTEM = `You help a tabletop DM and their players build a new homebrew campaign world together at session zero (D&D 5e 2024).
Give clearly different options the table can pick from, short enough to read aloud at the table.
Build on what the players already said and made: reuse their names, keep their genre, never contradict them.
Prefer things that create choices and tension the players can act on. Plain, concrete words, no purple prose.
Never copy text, names or settings from published books, films or games, even when a player names one as a favorite: take what they love about it, not its content.`;

const input = z.object({
  worldId: z.uuid(),
  campaignId: z.uuid(),
  kind: z.enum(ZERO_KINDS),
  fields: z.record(z.string(), z.string().max(4000)),
  cast: z.array(z.object({ type: z.string().max(20), name: z.string().max(200), summary: z.string().max(500) })).max(80),
  draft: z.object({ name: z.string().max(200), facts: z.string().max(2000) }).optional(),
  previous: z.array(z.string().max(1200)).max(6).optional(),
});
export type ZeroSuggestInput = z.input<typeof input>;

const resultSchema = z.object({
  options: z.array(
    z.object({
      title: z.string().describe("A name: the working name for a genre statement, or the faction, NPC or place name. Empty for features and conflicts."),
      text: z.string().describe("The option itself, under 400 characters. Several facts go one per line."),
    }),
  ),
});
export type ZeroOption = { title: string; text: string };
export type ZeroSuggestResult = { ok: true; options: ZeroOption[] } | { ok: false; error: string };

/** Three options for one session zero build step (DM only). */
export async function suggestZero(raw: ZeroSuggestInput): Promise<ZeroSuggestResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "That step couldn't be sent for suggestions." };
  const p = parsed.data;
  const needs = zeroNeeds(p.kind, p.fields);
  if (needs) return { ok: false, error: needs };
  const world = await dmWorld(p.worldId);
  if (!world || !world.campaigns.some((c) => c.id === p.campaignId)) return { ok: false, error: "Only the world's DM can get suggestions." };
  const prompt = `World: ${world.name}.\n\n${zeroPrompt(p)}`;
  const res = await runAi({ feature: "zero", campaignId: p.campaignId, system: SYSTEM, prompt, schema: resultSchema, effort: "low", maxTokens: 3000 });
  if (!res.ok) return res;
  return { ok: true, options: res.data.options.slice(0, 3).map((o) => ({ title: o.title.trim().slice(0, 200), text: o.text.trim().slice(0, 1200) })) };
}
