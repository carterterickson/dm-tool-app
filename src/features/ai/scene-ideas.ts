"use server";

import { z } from "zod";
import { entityIndex } from "@/features/lore/data";
import { sceneDraft, type SceneDraft } from "@/features/scenes/scene-ideas";
import { runAi } from "./client";
import { briefFor, campaignSources, dmWorld } from "./data";
import { buildPassages, formatPassages, rank } from "./retrieve";

const ideaSchema = z.object({
  name: z.string().describe("Short scene title."),
  summary: z.string().describe("What happens, in one line."),
  kind: z.enum(["social", "combat", "exploration", "puzzle", "travel"]),
  goal: z.string().describe("What the party is trying to do here, one line."),
  cast: z.array(z.string()).describe("Names of the NPCs present. Reuse existing NPC names exactly where they fit."),
  read_aloud: z.string().describe("Two to four sentences of boxed text to read to the table."),
  dialogue: z.array(z.string()).describe("Two to four entries, each 'NPC name: line' or 'If they …: response'."),
  outcomes: z.array(z.string()).describe("Two or three possible outcomes, one line each, naming the secrets, threads or places they touch."),
});
const resultSchema = z.object({ ideas: z.array(ideaSchema) });

const SYSTEM = `Suggest three scenes for the DM's next session, each ready to run tonight with little extra work.
- Each scene is a situation, not a script: someone wants something, there's pressure, and the party chooses how to deal with it.
- Build each scene where a PC's goal or struggle meets an open thread, a faction move or an NPC who wants something. Use existing names exactly.
- Pick up from the story so far and where the party is now.
- Vary the three: different kinds (social, combat, exploration, puzzle, travel), different PCs in the spotlight, different stakes.
- read_aloud follows the read-aloud rule. dialogue lines are in each NPC's own voice. outcomes cover success, failure and a mixed result, and name the thread, secret or place each one touches.`;

const input = z.object({
  worldId: z.uuid(),
  campaignId: z.uuid().optional(),
  prompt: z.string().trim().max(500).default(""),
});

export type SceneIdeasResult = { ok: true; ideas: SceneDraft[]; cost: number } | { ok: false; error: string };

/** Three scene ideas for the New scene form, filled in and linked to the world's entries. */
export async function sceneIdeas(raw: z.input<typeof input>): Promise<SceneIdeasResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Keep the idea under 500 characters." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world) return { ok: false, error: "Only the world's DM can get scene ideas." };
  const campaignId = p.campaignId && world.campaigns.some((c) => c.id === p.campaignId) ? p.campaignId : world.campaigns[0]?.id;
  if (!campaignId) return { ok: false, error: "Make a campaign first." };

  const [sources, index] = await Promise.all([campaignSources(world.id, campaignId), entityIndex(world.id)]);
  const brief = await briefFor(world, campaignId, sources);
  const npcs = sources.entities.filter((e) => e.type === "npc").slice(0, 60).map((e) => e.name);
  const passages = rank(buildPassages(sources, "dm"), `${p.prompt} scene session threads secrets clue`, 12_000, 16);
  const ask = [
    npcs.length ? `Existing NPCs you can cast: ${npcs.join(", ")}.` : "",
    passages.length ? `<related_notes>\n${formatPassages(passages)}\n</related_notes>` : "",
    `<request>\nGive 3 scene ideas for the next session.${p.prompt ? `\nThe DM's own words: "${p.prompt}". Honor them first.` : ""}\n</request>`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const res = await runAi({ feature: "brainstorm", campaignId, system: SYSTEM, brief, prompt: ask, schema: resultSchema, effort: "medium", maxTokens: 6000 });
  if (!res.ok) return res;
  return { ok: true, ideas: res.data.ideas.slice(0, 3).map((i) => sceneDraft(i, index)), cost: res.cost };
}
