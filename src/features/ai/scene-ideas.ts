"use server";

import { z } from "zod";
import { entityIndex } from "@/features/lore/data";
import { sceneDraft, type SceneDraft } from "@/features/scenes/scene-ideas";
import { runAi } from "./client";
import { campaignSources, dmWorld } from "./data";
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

const SYSTEM = `You help a tabletop DM prep scenes for their own homebrew campaign.
Give clearly different scene ideas (vary kind, tone and stakes) that a DM can run tonight with little extra work.
Ground every idea in the campaign notes provided: reuse existing NPCs, places, threads and secrets, and never contradict them.
Use existing names exactly as written. Invent new names only when needed and make them fit the world.
Never copy text from published books or settings. Keep every field short and usable at the table.`;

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
  const pcs = sources.entities.filter((e) => e.type === "pc").map((e) => `${e.name}${e.summary ? ` (${e.summary})` : ""}`);
  const npcs = sources.entities.filter((e) => e.type === "npc").slice(0, 60).map((e) => e.name);
  const passages = rank(buildPassages(sources, "dm"), `${p.prompt} scene session threads secrets`, 20_000, 24);
  const ask = [
    `World: ${world.name}.`,
    pcs.length ? `Player characters: ${pcs.join("; ")}.` : "",
    npcs.length ? `Existing NPCs: ${npcs.join(", ")}.` : "",
    passages.length ? `Campaign notes:\n${formatPassages(passages)}` : "No notes yet.",
    `Request: give 3 scene ideas for the next session.${p.prompt ? ` The DM says: "${p.prompt}"` : ""}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const res = await runAi({ feature: "brainstorm", campaignId, system: SYSTEM, prompt: ask, schema: resultSchema, effort: "low", maxTokens: 6000 });
  if (!res.ok) return res;
  return { ok: true, ideas: res.data.ideas.slice(0, 3).map((i) => sceneDraft(i, index)), cost: res.cost };
}
