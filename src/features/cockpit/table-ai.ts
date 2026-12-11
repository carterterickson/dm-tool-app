"use server";

import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { campaignSources, dmWorld } from "@/features/ai/data";
import { buildPassages, formatPassages, rank } from "@/features/ai/retrieve";

// AI help at the table (Stage 4): Off script! responses, Twist and Reskin. Each call is one
// short structured answer grounded in the campaign's own notes, cheap enough to use live.

const SYSTEM = `You help a tabletop DM who is running a live session right now. Answers must be usable in seconds:
short, concrete, in plain words, ready to say out loud. Ground every answer in the campaign notes provided:
reuse existing NPCs, places, threads and secrets by their exact names, and never contradict them.
Never copy text from published books. Never decide what the player characters do.`;

const base = z.object({
  worldId: z.uuid(),
  campaignId: z.uuid(),
  /** The block in play, as text: name, read-aloud, cast, secret, outcomes. */
  block: z.string().max(6000).default(""),
});

async function context(worldId: string, campaignId: string, focus: string) {
  const world = await dmWorld(worldId);
  if (!world || !world.campaigns.some((c) => c.id === campaignId)) return null;
  const sources = await campaignSources(world.id, campaignId);
  const passages = rank(buildPassages(sources, "dm"), focus, 16_000, 20);
  const pcs = sources.entities.filter((e) => e.type === "pc").map((e) => `${e.name}${e.summary ? ` (${e.summary})` : ""}`);
  return { world, notes: [`World: ${world.name}.`, pcs.length ? `Player characters: ${pcs.join("; ")}.` : "", passages.length ? `Campaign notes:\n${formatPassages(passages)}` : "No notes yet."].filter(Boolean).join("\n\n") };
}

const response = z.object({
  title: z.string().describe("Three to six words."),
  say: z.string().describe("What the DM says or does next, two or three sentences, ready to read out."),
  ties: z.string().describe("Which existing NPC, place, thread or secret this uses, one line. Empty if none."),
});

export type TableIdea = z.infer<typeof response>;
export type TableAiResult = { ok: true; ideas: TableIdea[]; cost: number } | { ok: false; error: string };

/** Off script! → "Players did X": three lore-fit ways to respond. */
export async function offScriptIdeas(raw: z.input<typeof base> & { did: string }): Promise<TableAiResult> {
  const p = base.extend({ did: z.string().trim().min(3).max(600) }).safeParse(raw);
  if (!p.success) return { ok: false, error: "Say in a few words what the players did." };
  const ctx = await context(p.data.worldId, p.data.campaignId, `${p.data.did} ${p.data.block}`);
  if (!ctx) return { ok: false, error: "Only the world's DM can ask for this." };
  const res = await runAi({
    feature: "brainstorm",
    campaignId: p.data.campaignId,
    system: SYSTEM,
    prompt: `${ctx.notes}\n\nThe scene in play:\n${p.data.block || "(no block open)"}\n\nThe players just went off script: "${p.data.did}".\nGive 3 clearly different ways the world responds (one that rolls with it, one that pushes back, one that ties it to a thread or secret).`,
    schema: z.object({ ideas: z.array(response) }),
    effort: "low",
    maxTokens: 2500,
  });
  return res.ok ? { ok: true, ideas: res.data.ideas.slice(0, 3), cost: res.cost } : res;
}

/** Twist: three reveals or complications drawn from secrets and open threads. */
export async function twistIdeas(raw: z.input<typeof base>): Promise<TableAiResult> {
  const p = base.safeParse(raw);
  if (!p.success) return { ok: false, error: "Couldn't read the scene." };
  const ctx = await context(p.data.worldId, p.data.campaignId, `${p.data.block} secret thread twist betrayal reveal`);
  if (!ctx) return { ok: false, error: "Only the world's DM can ask for this." };
  const res = await runAi({
    feature: "brainstorm",
    campaignId: p.data.campaignId,
    system: SYSTEM,
    prompt: `${ctx.notes}\n\nThe scene in play:\n${p.data.block || "(no block open)"}\n\nGive 3 twists the DM could drop into this scene now: reveals or complications built from the campaign's existing secrets and open threads. Each must fit what is already true.`,
    schema: z.object({ ideas: z.array(response) }),
    effort: "low",
    maxTokens: 2500,
  });
  return res.ok ? { ok: true, ideas: res.data.ideas.slice(0, 3), cost: res.cost } : res;
}

const reskin = z.object({
  name: z.string().describe("New block name, three to six words."),
  read_aloud: z.string().describe("Two to four sentences of read-aloud text for the new setting."),
  npc_lines: z.string().describe("Two to four lines, one per line, as 'Name: line'. Reuse existing NPC names where they fit."),
});
export type Reskin = z.infer<typeof reskin>;

/** Reskin a spare block so it fits where the party is right now. */
export async function reskinSpare(raw: z.input<typeof base> & { spare: string; where: string }): Promise<{ ok: true; reskin: Reskin; cost: number } | { ok: false; error: string }> {
  const p = base.extend({ spare: z.string().max(6000), where: z.string().trim().max(6000).default("") }).safeParse(raw);
  if (!p.success) return { ok: false, error: "Couldn't read the spare block." };
  const ctx = await context(p.data.worldId, p.data.campaignId, `${p.data.where} ${p.data.block}`);
  if (!ctx) return { ok: false, error: "Only the world's DM can ask for this." };
  const res = await runAi({
    feature: "brainstorm",
    campaignId: p.data.campaignId,
    system: SYSTEM,
    prompt: `${ctx.notes}\n\nWhere the party is now:\n${p.data.where || p.data.block || "(unknown)"}\n\nA spare block the DM wants to swap in:\n${p.data.spare}\n\nReskin it so it happens here and now: keep its structure and challenge, change names, place and flavor to fit.`,
    schema: reskin,
    effort: "low",
    maxTokens: 2000,
  });
  return res.ok ? { ok: true, reskin: res.data, cost: res.cost } : res;
}

/**
 * "Write one now" (usage test pick, Dec 10): a read-aloud for a block that has none, mid-session.
 * The DM struggles to describe on the fly, so this is short, sensory and spoiler-free.
 */
export async function readAloudNow(raw: z.input<typeof base>): Promise<{ ok: true; text: string; cost: number } | { ok: false; error: string }> {
  const p = base.safeParse(raw);
  if (!p.success) return { ok: false, error: "Couldn't read the scene." };
  const ctx = await context(p.data.worldId, p.data.campaignId, p.data.block);
  if (!ctx) return { ok: false, error: "Only the world's DM can ask for this." };
  const res = await runAi({
    feature: "brainstorm",
    campaignId: p.data.campaignId,
    system: SYSTEM,
    prompt: `${ctx.notes}\n\nThe scene in play:\n${p.data.block || "(no block open)"}\n\nWrite the read-aloud for the moment the players arrive in this scene: 2 to 4 short sentences, second person plural, in the present tense. One thing they see, one they hear or smell, something moving, and one detail that invites a closer look. Use the place and people named in the scene. No secrets, no clues they haven't earned, nothing about what the characters feel or decide.`,
    schema: z.object({ read_aloud: z.string().describe("2 to 4 short sentences, ready to read out.") }),
    effort: "low",
    maxTokens: 1500,
  });
  return res.ok ? { ok: true, text: res.data.read_aloud.trim().slice(0, 1500), cost: res.cost } : res;
}
