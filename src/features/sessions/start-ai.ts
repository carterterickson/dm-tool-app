"use server";

import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { briefFor, campaignSources, dmWorld } from "@/features/ai/data";
import { buildPassages, formatPassages, rank } from "@/features/ai/retrieve";
import { startPrompt, type StartPitch } from "./start-prompt";

// Strong start, Carter's pick B (Dec 7): three openings built from the campaign, each with the
// five answers of pick A (where, what's happening, thread or PC goal, first choice, senses).

const input = z.object({
  worldId: z.uuid(),
  campaignId: z.uuid().nullish(),
  block: z.object({ name: z.string().max(200), summary: z.string().max(600).default(""), kind: z.string().max(120).default("") }).nullish(),
  lastTime: z.array(z.string().max(600)).max(12).default([]),
  threads: z.array(z.string().max(200)).max(12).default([]),
  spotlight: z.array(z.object({ name: z.string().max(120), goal: z.string().max(400).default(""), moment: z.string().max(400).default("") })).max(6).default([]),
  world: z.array(z.string().max(300)).max(12).default([]),
  previous: z.array(z.string().max(200)).max(9).default([]),
});
export type StartPitchInput = z.input<typeof input>;
export type StartPitchResult = { ok: true; pitches: StartPitch[] } | { ok: false; error: string };

const schema = z.object({
  pitches: z.array(
    z.object({
      title: z.string().describe("A short name for the opening, 2 to 6 words."),
      where: z.string().describe("Where the PCs are when it starts: a place and a moment."),
      happening: z.string().describe("What is already happening, in motion, that needs them now. One or two sentences."),
      tie: z.string().describe("The open thread or the PC goal it touches, by its exact name."),
      choice: z.string().describe("The choice the players face in the first two minutes: two or three real options."),
      senses: z.string().describe("One sight, one sound, one smell."),
    }),
  ),
});

/** Three strong-start pitches for tonight (DM only). Nothing is saved here. */
export async function pitchStrongStarts(raw: StartPitchInput): Promise<StartPitchResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Nothing to pitch from yet." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world) return { ok: false, error: "Only the world's DM can use AI here." };
  const campaignId = p.campaignId && world.campaigns.some((c) => c.id === p.campaignId) ? p.campaignId : world.campaigns[0]?.id;
  if (!campaignId) return { ok: false, error: "Make a campaign first." };
  const sources = await campaignSources(world.id, campaignId);
  const brief = await briefFor(world, campaignId, sources);
  const query = [p.block?.name, p.block?.summary, ...p.threads, ...p.spotlight.map((s) => `${s.name} ${s.goal}`), ...p.world].join(" ");
  const passages = rank(buildPassages(sources, "dm"), query, 8_000, 12);
  const { system, prompt } = startPrompt({ ...p, block: p.block ?? null, related: passages.length ? formatPassages(passages) : "" });
  const res = await runAi({ feature: "brainstorm", campaignId, system, brief, prompt, schema, effort: "medium", maxTokens: 3000 });
  if (!res.ok) return res;
  const pitches = res.data.pitches
    .map((x) => ({ title: x.title.trim().slice(0, 120), where: x.where.trim().slice(0, 400), happening: x.happening.trim().slice(0, 600), tie: x.tie.trim().slice(0, 400), choice: x.choice.trim().slice(0, 400), senses: x.senses.trim().slice(0, 400) }))
    .filter((x) => x.title && x.happening)
    .slice(0, 3);
  if (!pitches.length) return { ok: false, error: "The AI came back empty. Try again." };
  return { ok: true, pitches };
}
