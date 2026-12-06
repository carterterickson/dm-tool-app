"use server";

import { z } from "zod";
import { runAi } from "./client";
import { dmWorld } from "./data";

const SYSTEM = `You help a tabletop DM start a new homebrew campaign (D&D 5e 2024).
Give three clearly different options. Plain, concrete words, no purple prose.
Build on what the DM already wrote; keep their genre and names, never contradict them.
Never copy names, titles or settings from published books, films or games.`;

const input = z.object({
  worldId: z.uuid(),
  campaignId: z.uuid(),
  kind: z.enum(["pitch", "name"]),
  draft: z.object({
    pitch: z.string().max(300),
    truths: z.string().max(8000),
    town: z.string().max(200),
    threats: z.array(z.string().max(200)).max(3),
  }),
});
export type SetupSuggestInput = z.input<typeof input>;
export type SetupSuggestResult = { ok: true; options: string[] } | { ok: false; error: string };

const resultSchema = z.object({ options: z.array(z.string().describe("One option, nothing else")) });

/** What the wizard knows so far, as a short brief. Pure, exported for tests. */
export async function setupBrief(d: SetupSuggestInput["draft"], world: string): Promise<string> {
  const parts = [`World: ${world}.`];
  if (d.pitch.trim()) parts.push(`Pitch: ${d.pitch.trim()}`);
  if (d.truths.trim()) parts.push(`Truths:\n${d.truths.trim()}`);
  if (d.town.trim()) parts.push(`Starting place: ${d.town.trim()}`);
  const threats = d.threats.map((t) => t.trim()).filter(Boolean);
  if (threats.length) parts.push(`Threats: ${threats.join("; ")}`);
  return parts.join("\n");
}

/** Three pitches or three campaign titles for the setup wizard (DM only, note on #232). */
export async function suggestSetup(raw: SetupSuggestInput): Promise<SetupSuggestResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "That step couldn't be sent for suggestions." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world || !world.campaigns.some((c) => c.id === p.campaignId)) return { ok: false, error: "Only the world's DM can get suggestions." };
  const ask =
    p.kind === "pitch"
      ? "Write three campaign pitches: one sentence each, under 25 words, saying who the heroes are, where, and what goes wrong. Make them different genres or tones unless a pitch is already given, then make them variations on it."
      : "Write three campaign titles, 2 to 5 words each, that fit this campaign. Evocative, easy to say at the table.";
  const prompt = `${await setupBrief(p.draft, world.name)}\n\n${ask}`;
  const res = await runAi({ feature: "zero", campaignId: p.campaignId, system: SYSTEM, prompt, schema: resultSchema, effort: "low", maxTokens: 1500 });
  if (!res.ok) return res;
  const max = p.kind === "pitch" ? 300 : 120;
  return { ok: true, options: res.data.options.map((o) => o.trim().replace(/^["“]|["”]$/g, "").slice(0, max)).filter(Boolean).slice(0, 3) };
}
