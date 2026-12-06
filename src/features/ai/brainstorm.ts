"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { KIND_KEYS, KINDS, proposalFrom, refineLine, type Kind, type Option, type Style } from "./brainstorm-kinds";
import { runAi } from "./client";
import { campaignSources, dmWorld } from "./data";
import { buildPassages, formatPassages, rank } from "./retrieve";

const optionSchema = z.object({
  title: z.string().describe("A short name or headline."),
  summary: z.string().describe("One sentence."),
  details: z.string().describe("Up to 120 words, markdown allowed. Ready to use at the table."),
});
const resultSchema = z.object({ options: z.array(optionSchema) });

const SYSTEM = `You are a brainstorming partner for a tabletop DM running their own homebrew world.
Give clearly different options, so the DM can pick or remix one. Vary tone, angle and scale across the options.
Ground every option in the world notes provided: reuse existing names, places, factions and truths where they fit, and never contradict them.
Invent new names only when needed, and make them fit the world's existing naming style.
Never copy text from published books or settings. Keep each option short and usable at the table.`;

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
  const focus = p.entityId ? sources.entities.find((e) => e.id === p.entityId) : undefined;
  const pcs = sources.entities.filter((e) => e.type === "pc").map((e) => `${e.name}${e.summary ? ` (${e.summary})` : ""}`);
  const query = [p.prompt, focus?.name ?? "", focus?.summary ?? "", focus?.tags.join(" ") ?? ""].join(" ");
  const passages = rank(buildPassages(sources, "dm"), query, 24_000, 30).filter((x) => x.id !== focus?.id);
  const focusText = focus
    ? `Focus entry: ${focus.name} (${focus.type})\n${focus.summary}\n${focus.md}\n${Object.entries(focus.fields).map(([k, v]) => `${k}: ${v}`).join("\n")}\nDM notes: ${focus.secret ?? ""}`.slice(0, 6000)
    : "";

  const ask = [
    `World: ${world.name}.`,
    pcs.length ? `Player characters: ${pcs.join("; ")}.` : "",
    focusText,
    passages.length ? `Related world notes:\n${formatPassages(passages)}` : "No related notes yet.",
    `Request: give ${p.count} options for ${KINDS[p.kind].ask}.${p.prompt ? ` The DM says: "${p.prompt}"` : ""}`,
    p.refine ? `Earlier options:\n${p.refine.previous.map((o, i) => `#${i + 1} ${o.title}: ${o.summary}`).join("\n")}\n${refineLine(p.refine.style as Style, p.refine)}` : "",
  ].filter(Boolean).join("\n\n");

  const res = await runAi({ feature: "brainstorm", campaignId, system: SYSTEM, prompt: ask, schema: resultSchema, effort: "low", maxTokens: 8000 });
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
  const passages = rank(buildPassages(sources, "dm"), `${p.text} ${p.source}`, 8000, 10);
  const res = await runAi({
    feature: "brainstorm",
    campaignId: p.campaignId,
    system: SYSTEM,
    prompt: `World: ${world.name}.\n${passages.length ? `Related notes:\n${formatPassages(passages)}\n` : ""}\nAn offscreen world event, from ${p.source || "the world"}: "${p.text}"\nWrite 3 different one-line versions of this event with concrete, evocative detail. Same facts, under 200 characters each.`,
    schema: flavorSchema,
    effort: "low",
    maxTokens: 3000,
  });
  if (!res.ok) return res;
  return { ok: true, options: res.data.options.map((o) => o.trim().slice(0, 200)).filter(Boolean).slice(0, 3) };
}
