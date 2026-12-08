"use server";

import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { briefFor, campaignSources, dmWorld } from "@/features/ai/data";
import { buildPassages, formatPassages, rank } from "@/features/ai/retrieve";
import { BLOCK_JOBS, BLOCK_TYPE_KEY, BLOCK_TYPES } from "@/features/blocks/catalog";
import { createGuided } from "@/features/create/actions";
import { blockIdeaPrompt, cleanIdeas, type BlockIdea } from "./block-idea";

// Plan tonight, "Make one for me" (Carter's note #375, Dec 8): three blocks that fit the next open
// slot and the campaign; Use this one saves it to the world's shelf and puts it on tonight's list.

const input = z.object({
  worldId: z.uuid(),
  campaignId: z.uuid().nullish(),
  job: z.enum(BLOCK_JOBS.map((j) => j.key) as [string, ...string[]]),
  tonight: z.array(z.string().max(240)).max(12).default([]),
  threads: z.array(z.string().max(200)).max(12).default([]),
  spotlight: z.array(z.string().max(400)).max(6).default([]),
  situations: z.array(z.string().max(200)).max(12).default([]),
  wish: z.string().max(400).default(""),
  previous: z.array(z.string().max(200)).max(9).default([]),
});
export type BlockIdeaInput = z.input<typeof input>;
export type BlockIdeaResult = { ok: true; ideas: BlockIdea[] } | { ok: false; error: string };

const schema = z.object({
  ideas: z.array(
    z.object({
      name: z.string().describe("A short, evocative block name, 2 to 6 words."),
      type: z.string().describe("The block type key, exactly as listed."),
      variant: z.string().describe("The variant key of that type, exactly as listed."),
      summary: z.string().describe("What happens and what's at stake, in two sentences, with exact campaign names."),
      why: z.string().describe("Why it fits tonight: the thread, PC or situation it serves, in under 15 words."),
    }),
  ),
});

/** Three block ideas for tonight's next slot (DM only). Nothing is saved here. */
export async function ideasForTonight(raw: BlockIdeaInput): Promise<BlockIdeaResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Nothing to work from yet." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world) return { ok: false, error: "Only the world's DM can use AI here." };
  const campaignId = p.campaignId && world.campaigns.some((c) => c.id === p.campaignId) ? p.campaignId : world.campaigns[0]?.id;
  if (!campaignId) return { ok: false, error: "Make a campaign first." };
  const sources = await campaignSources(world.id, campaignId);
  const brief = await briefFor(world, campaignId, sources);
  const passages = rank(buildPassages(sources, "dm"), [p.wish, ...p.threads, ...p.spotlight, ...p.situations, ...p.tonight].join(" "), 8_000, 12);
  const { system, prompt } = blockIdeaPrompt({ ...p, related: passages.length ? formatPassages(passages) : "" });
  const res = await runAi({ feature: "brainstorm", campaignId, system, brief, prompt, schema, effort: "medium", maxTokens: 2500 });
  if (!res.ok) return res;
  const ideas = cleanIdeas(res.data.ideas);
  if (!ideas.length) return { ok: false, error: "The AI came back empty. Try again." };
  return { ok: true, ideas };
}

/** Save a picked idea as a block on the world's shelf. */
export async function saveBlockIdea(raw: { worldId: string; job: string; idea: BlockIdea }) {
  const job = BLOCK_JOBS.some((j) => j.key === raw.job) ? raw.job : "obstacle";
  const [idea] = cleanIdeas([raw.idea]);
  if (!idea) return { ok: false as const, error: "That idea isn't a block type the app knows." };
  if (!BLOCK_TYPES.some((t) => t.key === idea.type)) return { ok: false as const, error: "Unknown block type." };
  return createGuided({ worldId: raw.worldId, type: BLOCK_TYPE_KEY, name: idea.name, summary: idea.summary, status: "ready", fields: { block_type: idea.type, variant: idea.variant, job } });
}
