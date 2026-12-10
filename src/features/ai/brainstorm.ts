"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { KIND_KEYS, KINDS, proposalFrom, refineLine, type Kind, type Option, type Style } from "./brainstorm-kinds";
import { runAi } from "./client";
import { briefFor, campaignSources, dmWorld } from "./data";
import { clip, entryText } from "./brief";
import { buildPassages, formatPassages, rank } from "./retrieve";

const optionSchema = z.object({
  title: z.string().describe("A short name or headline."),
  summary: z.string().describe("One sentence."),
  details: z.string().describe("Up to 160 words: the labeled lines the request asks for, one per line, as 'Label: text'. Ready to use at the table."),
});
const resultSchema = z.object({ options: z.array(optionSchema) });

const SYSTEM = `Brainstorm options for one thing the DM asked for, so they can pick one or remix several.
- Each option must fit the campaign brief: its genre, tone, truths and table limits.
- Each option must hook into at least one existing person, place, faction or thread by its exact name, and into at least one player character's goal, obstacle or struggle. Say which in the details.
- Make the options clearly different from each other: different angle, scale, emotional register within the campaign's tone, and different PCs or threads.
- If a focus entry is given, every option is about that entry: build on what it already says and never contradict it.
- Return exactly the number of options asked for. When the DM's words describe one thing, give that many different takes on it.
- Follow the requested shape for title, summary and details exactly.`;

const input = z.object({
  worldId: z.uuid(),
  campaignId: z.uuid().optional(),
  entityId: z.uuid().optional(),
  kind: z.enum(KIND_KEYS as [Kind, ...Kind[]]),
  prompt: z.string().trim().max(500).default(""),
  count: z.number().int().min(2).max(8).default(6),
  refine: z
    .object({
      style: z.enum(["more", "weirder", "darker", "lighter", "simpler", "pc"]),
      n: z.number().int().min(1).max(8).optional(),
      pc: z.string().max(120).optional(),
      previous: z.array(optionSchema).max(8),
    })
    .optional(),
});

export type BrainstormResult = { ok: true; options: Option[]; cost: number; campaignId: string } | { ok: false; error: string };

/** "Give me 6 options" (F-11.02), grounded in the world's own notes. */
export async function brainstorm(raw: z.input<typeof input>): Promise<BrainstormResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Check the request: a prompt up to 500 characters." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world) return { ok: false, error: "Only the world's DM can brainstorm." };
  const campaignId = p.campaignId && world.campaigns.some((c) => c.id === p.campaignId) ? p.campaignId : world.campaigns[0]?.id;
  if (!campaignId) return { ok: false, error: "Make a campaign first." };

  const sources = await campaignSources(world.id, campaignId);
  const brief = await briefFor(world, campaignId, sources);
  const focus = p.entityId ? sources.entities.find((e) => e.id === p.entityId) : undefined;
  const query = [p.prompt, focus?.name ?? "", focus?.summary ?? "", focus?.tags.join(" ") ?? "", KINDS[p.kind].label].join(" ");
  const passages = rank(buildPassages(sources, "dm"), query, 14_000, 18).filter((x) => x.id !== focus?.id);
  const focusText = focus ? entryText(focus, new Map(sources.entities.map((e) => [e.id, e.name]))).slice(0, 5000) : "";
  const kind = KINDS[p.kind];

  const ask = [
    focusText ? `<focus_entry>\n${focusText}\n</focus_entry>` : "",
    passages.length ? `<related_notes>\n${formatPassages(passages)}\n</related_notes>` : "",
    `<request>\nGive ${p.count} options for ${kind.ask}${focus ? ` for ${focus.name}` : ""}.${p.prompt ? `\nThe DM's own words: "${p.prompt}". Honor them first.` : ""}\nShape of each option: ${kind.spec}\n</request>`,
    p.refine ? `<earlier_options>\n${p.refine.previous.map((o, i) => `#${i + 1} ${o.title}: ${o.summary}`).join("\n")}\n</earlier_options>\n${refineLine(p.refine.style as Style, p.refine)}` : "",
  ].filter(Boolean).join("\n\n");

  const res = await runAi({ feature: "brainstorm", campaignId, system: SYSTEM, brief, prompt: ask, schema: resultSchema, effort: "medium", maxTokens: 16000 });
  if (!res.ok) return res;
  return { ok: true, options: res.data.options.slice(0, p.count), cost: res.cost, campaignId };
}

const saveInput = z.object({
  worldId: z.uuid(),
  campaignId: z.uuid(),
  kind: z.enum(KIND_KEYS as [Kind, ...Kind[]]),
  prompt: z.string().max(500).default(""),
  option: optionSchema,
  /** Add to this entry instead of making a new one. */
  targetId: z.uuid().optional(),
});

/** Save an option to the approval inbox as an AI draft (T-11.02.04). It is not lore until approved. */
export async function saveOption(raw: z.input<typeof saveInput>): Promise<{ ok: boolean; error?: string }> {
  const parsed = saveInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "That option couldn't be saved." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world || !world.campaigns.some((c) => c.id === p.campaignId)) return { ok: false, error: "Only the world's DM can save drafts." };
  const draft = proposalFrom(p.option, p.kind, p.prompt);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("proposals").insert({
    campaign_id: p.campaignId,
    source: "ai",
    kind: p.targetId ? "addition" : "new",
    target_id: p.targetId ?? null,
    entity_type: draft.entity_type,
    name: p.targetId ? "" : draft.name,
    body: p.targetId ? `**${draft.name}**\n\n${draft.body}` : draft.body,
    cite: draft.cite,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/w/${p.worldId}/c/${p.campaignId}/approvals`);
  return { ok: true };
}

const flavorInput = z.object({ worldId: z.uuid(), campaignId: z.uuid(), text: z.string().trim().min(3).max(200), source: z.string().max(200).default("") });
const flavorSchema = z.object({ options: z.array(z.string().describe("One event line, under 200 characters.")) });

/** World turn flavor (T-07.04.05): three livelier ways to say what happened offscreen. */
export async function flavorEvent(raw: z.input<typeof flavorInput>): Promise<{ ok: true; options: string[] } | { ok: false; error: string }> {
  const parsed = flavorInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Nothing to describe." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world || !world.campaigns.some((c) => c.id === p.campaignId)) return { ok: false, error: "Only the world's DM can do this." };
  const sources = await campaignSources(world.id, p.campaignId);
  const brief = await briefFor(world, p.campaignId, sources, "lite");
  // Player-safe notes only: these lines get read out or posted as news, so DM-only notes must never feed them.
  const passages = rank(buildPassages(sources, "player"), `${p.text} ${p.source}`, 6000, 8);
  const res = await runAi({
    feature: "brainstorm",
    campaignId: p.campaignId,
    system: `Rewrite one offscreen world event so it feels alive when the DM reads it out or posts it as news.
- Players hear or read these lines. Say only what people in the world could see, hear or gossip about. Never reveal a secret, who is secretly behind something, or a plan nobody has seen yet.
- Never use game terms: no clocks, slices, progress like 4/6, portents, fronts or rolls. Show what happened in the world instead.
- Keep the facts exactly: who did what, where. Add one concrete detail a witness would notice (a sound, an object left behind, what people are saying).
- Write in the campaign's tone. Each version under 200 characters, one line, no quotation marks around it.
- Make the three versions different: one as plain report, one through a witness's eyes, one as gossip or a public notice.`,
    brief,
    prompt: [
      passages.length ? `<related_notes>\n${formatPassages(passages)}\n</related_notes>` : "",
      `<event source="${clip(p.source || "the world", 80)}">${p.text}</event>`,
      "Write 3 versions.",
    ].filter(Boolean).join("\n\n"),
    schema: flavorSchema,
    effort: "low",
    maxTokens: 3000,
  });
  if (!res.ok) return res;
  return { ok: true, options: res.data.options.map((o) => o.trim().slice(0, 200)).filter(Boolean).slice(0, 3) };
}

