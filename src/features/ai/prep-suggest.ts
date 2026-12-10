"use server";

import { z } from "zod";
import { runAi } from "./client";
import { briefFor, campaignSources, dmWorld } from "./data";
import { SUGGEST_STYLES, lastTime, suggestPrompt, type SuggestStyle } from "./prep-suggest-kinds";
import { buildPassages, formatPassages, rank } from "./retrieve";

const SYSTEM = `Suggest options for one step of the DM's session prep. The DM preps with an 8-step checklist (look back, the PCs, world turn, plan tonight's blocks, strong start, develop the blocks, spares, rehearse aloud). Each option becomes one checklist line they can run from at the table.
- Use the session's prep so far: build on it, fill its gaps, never repeat a line already there, and never contradict it.
- Each option must name the existing PC, NPC, faction, thread or place it uses, and the why line says which PC goal, thread or recent event it ties to.
- Make the three options different in kind (for example one quiet, one tense, one strange), and spread them across different PCs.
- Write the line itself in plain table language. Use " · " between its parts.`;

const step = z.object({ key: z.string().max(40), title: z.string().max(120), items: z.array(z.string().max(2000)).max(40) });
const input = z.object({
  worldId: z.uuid(),
  campaignId: z.uuid(),
  /** The session being prepped, so Look back reads the session right before it. */
  sessionId: z.uuid().optional(),
  step,
  others: z.array(step).max(20),
  style: z.enum(Object.keys(SUGGEST_STYLES) as [SuggestStyle, ...SuggestStyle[]]).optional(),
  previous: z.array(z.string().max(1200)).max(6).optional(),
});
export type SuggestInput = z.input<typeof input>;

const resultSchema = z.object({
  options: z.array(
    z.object({
      text: z.string().describe("The checklist line, under 700 characters. May use the · separator between parts."),
      why: z.string().describe("Under 90 characters: which existing PC, goal, thread, place or NPC it ties to."),
    }),
  ),
});
export type Suggestion = { text: string; why: string };
export type SuggestResult = { ok: true; options: Suggestion[] } | { ok: false; error: string };

/** Three options for one prep step, from the world's notes and this session's prep (DM only). */
export async function suggestPrep(raw: SuggestInput): Promise<SuggestResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "That step couldn't be sent for suggestions." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world || !world.campaigns.some((c) => c.id === p.campaignId)) return { ok: false, error: "Only the world's DM can get suggestions." };

  const sources = await campaignSources(world.id, p.campaignId);
  const brief = await briefFor(world, p.campaignId, sources);
  const query = [p.step.title, ...p.step.items, ...p.others.flatMap((s) => s.items)].join(" ").slice(0, 4000);
  const passages = rank(buildPassages(sources, "dm"), query, 12_000, 16);
  const prompt = [
    p.step.key === "look_back" ? lastTime(sources.sessions, p.sessionId) : "",
    passages.length ? `<related_notes>\n${formatPassages(passages)}\n</related_notes>` : "",
    suggestPrompt({ step: p.step, others: p.others, count: 3, style: p.style, previous: p.previous }),
  ]
    .filter(Boolean)
    .join("\n\n");

  const res = await runAi({ feature: "prep", campaignId: p.campaignId, system: SYSTEM, brief, prompt, schema: resultSchema, effort: "medium", maxTokens: 6000 });
  if (!res.ok) return res;
  return { ok: true, options: res.data.options.slice(0, 3).map((o) => ({ text: o.text.trim().slice(0, 2000), why: o.why.trim().slice(0, 200) })) };
}

