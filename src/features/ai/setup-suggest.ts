"use server";

import { z } from "zod";
import { runAi } from "./client";
import { briefFor, campaignSources, dmWorld } from "./data";
import { SETUP_ASK, setupBrief, type SetupKind } from "./setup-suggest-kinds";

const SYSTEM = `Help the DM start a new campaign with a short setup wizard: pitch, truths, a starting place, adventure sites, threats, then a title.
- Build on every answer the DM already gave in the wizard (below) and on anything already in their world (the brief). Keep their genre, tone and names; never contradict them.
- If the wizard is still empty, offer three clearly different directions the DM could take, not three versions of the same idea.
- Everything should give players something to do: a place to go, a person who wants something, a danger with a clock.
- People already in the world keep the role they have. A new person gets a new full name: never an existing person's first name, and never a player character's first or last name.
- Plain, concrete words. Follow the shape asked for exactly; each option is one line.`;

const input = z.object({
  worldId: z.uuid(),
  campaignId: z.uuid(),
  kind: z.enum(["pitch", "name", "truth", "town", "site", "threat"]),
  draft: z.object({
    pitch: z.string().max(300),
    truths: z.string().max(8000),
    town: z.string().max(200),
    townAspects: z.string().max(2000).default(""),
    sites: z.array(z.string().max(300)).max(6).default([]),
    threats: z.array(z.string().max(200)).max(3),
  }),
  previous: z.array(z.string().max(1200)).max(6).optional(),
});
export type SetupSuggestInput = z.input<typeof input>;
export type SetupSuggestResult = { ok: true; options: string[] } | { ok: false; error: string };

const resultSchema = z.object({ options: z.array(z.string().describe("One option on one line, in the exact shape asked for, nothing else")) });

const MAX: Record<SetupKind, number> = { pitch: 300, name: 120, truth: 300, town: 1200, site: 300, threat: 400 };

/** Three options for one setup wizard step (DM only). Picking one fills the step; nothing is saved here. */
export async function suggestSetup(raw: SetupSuggestInput): Promise<SetupSuggestResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "That step couldn't be sent for suggestions." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world || !world.campaigns.some((c) => c.id === p.campaignId)) return { ok: false, error: "Only the world's DM can get suggestions." };
  const sources = await campaignSources(world.id, p.campaignId);
  const brief = await briefFor(world, p.campaignId, sources, "lite");
  const prompt = [
    `<wizard_so_far>\n${setupBrief(p.draft)}\n</wizard_so_far>`,
    `<request>\nGive 3 options. Each one is ${SETUP_ASK[p.kind as SetupKind]}\n</request>`,
    p.previous?.length ? `<earlier_options>\n${p.previous.map((o, i) => `#${i + 1} ${o}`).join("\n")}\n</earlier_options>\nMake the new ones clearly different from these.` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const res = await runAi({ feature: "zero", campaignId: p.campaignId, system: SYSTEM, brief, prompt, schema: resultSchema, effort: "low", maxTokens: 2000 });
  if (!res.ok) return res;
  const max = MAX[p.kind as SetupKind];
  return { ok: true, options: res.data.options.map((o) => o.trim().replace(/^["“]|["”]$/g, "").slice(0, max)).filter(Boolean).slice(0, 3) };
}
