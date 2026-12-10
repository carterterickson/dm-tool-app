"use server";

import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { briefFor, campaignSources, dmWorld } from "@/features/ai/data";
import { buildPassages, formatPassages, rank } from "@/features/ai/retrieve";
import { FEATURE_KINDS, GROUNDS, readScene, type Scene } from "./scene";
import { scenePrompt } from "./scene-prompt";

// "Draft sections and map" in Prep's Sections part (#400). One call, grounded in the campaign
// brief and the notes that match the block. Nothing is saved here: the DM looks, then keeps it.

const input = z.object({
  worldId: z.uuid(),
  campaignId: z.uuid().nullish(),
  name: z.string().max(200).default(""),
  summary: z.string().max(600).default(""),
  known: z.record(z.string().max(120), z.string().max(2000)).default({}),
  people: z.array(z.string().max(120)).max(80).default([]),
});
export type SceneDraftInput = z.input<typeof input>;
export type SceneDraftResult = { ok: true; scene: Scene } | { ok: false; error: string };

const n = z.number();
const schema = z.object({
  ground: z.enum(GROUNDS),
  sections: z.array(
    z.object({
      name: z.string(),
      x: n,
      y: n,
      seen: z.string().describe("Only what the players can see, hear and smell. No secrets."),
      things: z.array(
        z.object({
          kind: z.enum(["npc", "creature", "object"]),
          name: z.string(),
          who: z.string(),
          voice: z.string().describe("NPCs only; empty otherwise."),
          lines: z.array(z.string()),
          dm: z.string().describe("DM only: the truth, what it takes, what a check finds."),
          x: n.describe("Where it stands on the map."),
          y: n,
        }),
      ),
    }),
  ),
  features: z.array(z.object({ k: z.enum(FEATURE_KINDS), x: n, y: n, w: n, h: n, r: n })),
});

export async function draftScene(raw: SceneDraftInput): Promise<SceneDraftResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Nothing to draft from yet." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world) return { ok: false, error: "Only the world's DM can use AI here." };
  const campaignId = p.campaignId && world.campaigns.some((c) => c.id === p.campaignId) ? p.campaignId : world.campaigns[0]?.id;
  if (!campaignId) return { ok: false, error: "Make a campaign first." };
  const sources = await campaignSources(world.id, campaignId);
  const brief = await briefFor(world, campaignId, sources);
  const passages = rank(buildPassages(sources, "dm"), [p.name, p.summary, ...Object.values(p.known)].join(" "), 8_000, 10);
  const { system, prompt } = scenePrompt({ ...p, related: passages.length ? formatPassages(passages) : "" });
  const res = await runAi({ feature: "brainstorm", campaignId, system, brief, prompt, schema, effort: "medium", maxTokens: 16000 });
  if (!res.ok) return res;
  const d = res.data;
  const scene = readScene({
    ground: d.ground,
    features: d.features,
    sections: d.sections.map((s) => ({ ...s, things: s.things.map(({ x, y, ...t }) => ({ ...t, at: [x, y] })) })),
  });
  if (!scene.sections.length) return { ok: false, error: "The AI came back empty. Try again." };
  return { ok: true, scene };
}
