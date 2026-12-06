"use server";

import { z } from "zod";
import { runAi } from "./client";
import { campaignSources, dmWorld } from "./data";
import { SUGGEST_STYLES, suggestPrompt, type SuggestStyle } from "./prep-suggest-kinds";
import { buildPassages, formatPassages, rank } from "./retrieve";
import { plainMentions } from "@/features/story/arcs";

const SYSTEM = `You help a tabletop DM prep one step of their next session, in their own homebrew world (D&D 5e 2024).
Give clearly different options the DM can pick from. Each option is one checklist line, ready to use at the table.
Ground every option in the world notes and the session's prep: reuse existing names, places, factions, PC goals and truths, and never contradict them.
Players set their characters' goals and inner struggles; the DM builds external obstacles that push on those struggles. Factions advance their short-term goals. Prefer situations over plots.
Read-aloud text is natural and spoken: short sentences, concrete senses, no purple prose, never says what the players feel or do.
Write plain text with at most light markdown. Never copy text from published books or settings.`;

const step = z.object({ key: z.string().max(40), title: z.string().max(120), items: z.array(z.string().max(2000)).max(40) });
const input = z.object({
  worldId: z.uuid(),
  campaignId: z.uuid(),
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
  const pcs = sources.entities
    .filter((e) => e.type === "pc" && e.status !== "retired" && e.status !== "dead")
    .map((src) => ({ ...src, fields: { ...src.fields, ...src.dmFields } }))
    .map((e) =>
      [
        `${e.name}${e.summary ? ` (${e.summary})` : ""}`,
        e.fields.goals && `Goals: ${e.fields.goals}`,
        e.fields.arc_type && `Arc: ${e.fields.arc_type}`,
        e.fields.obstacle && `Obstacle: ${plainMentions(e.fields.obstacle)}`,
        (e.fields.struggle || e.fields.fears) && `Struggle: ${plainMentions(e.fields.struggle || e.fields.fears)}`,
      ]
        .filter(Boolean)
        .join(". "),
    );
  const factions = sources.entities
    .filter((e) => e.type === "faction" && e.status !== "destroyed")
    .map((src) => ({ ...src, fields: { ...src.fields, ...src.dmFields } }))
    .map((e) => {
      const g = [e.fields.goal_short_1, e.fields.goal_short_2].filter(Boolean).map((x) => plainMentions(x!));
      return `${e.name}${e.fields.role ? ` (${e.fields.role})` : ""}${g.length ? `. Short-term goals: ${g.join("; ")}` : ""}${e.fields.goal_mid ? `. Mid-term: ${plainMentions(e.fields.goal_mid)}` : ""}${e.fields.goal ? `. Long-term: ${plainMentions(e.fields.goal)}` : ""}`;
    });
  const query = [p.step.title, ...p.step.items, ...p.others.flatMap((s) => s.items)].join(" ").slice(0, 4000);
  const passages = rank(buildPassages(sources, "dm"), query, 20_000, 24);
  const prompt = [
    `World: ${world.name}.`,
    pcs.length ? `Player characters: ${pcs.join("; ")}.` : "",
    factions.length ? `Factions: ${factions.join("; ")}.` : "",
    passages.length ? `Related world notes:\n${formatPassages(passages)}` : "No related notes yet.",
    suggestPrompt({ step: p.step, others: p.others, count: 3, style: p.style, previous: p.previous }),
  ]
    .filter(Boolean)
    .join("\n\n");

  const res = await runAi({ feature: "prep", campaignId: p.campaignId, system: SYSTEM, prompt, schema: resultSchema, effort: "low", maxTokens: 4000 });
  if (!res.ok) return res;
  return { ok: true, options: res.data.options.slice(0, 3).map((o) => ({ text: o.text.trim().slice(0, 2000), why: o.why.trim().slice(0, 200) })) };
}
