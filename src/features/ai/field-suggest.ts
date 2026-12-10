"use server";

import { z } from "zod";
import { runAi } from "./client";
import { briefFor, campaignSources, dmWorld } from "./data";
import { buildPassages, formatPassages, rank } from "./retrieve";
import { fieldPrompt } from "./field-suggest-prompt";
import { rememberOptions } from "./option-bank";

// "Fill this in with AI" for any form field the DM has to invent (prompt audit, Dec 2026):
// a lore entry's field, a block's variant questions, a PC's arc. One call, grounded in the
// campaign brief and the notes that match what the DM already wrote. Nothing is saved here.

const input = z.object({
  worldId: z.uuid(),
  campaignId: z.uuid().nullish(),
  /** What the form is about, e.g. "NPC" or "Block: Heist · Plan" */
  kind: z.string().max(300),
  name: z.string().max(200).default(""),
  summary: z.string().max(600).default(""),
  /** What the DM already wrote on this form, label → text. */
  known: z.record(z.string().max(120), z.string().max(2000)).default({}),
  /** The fields to fill, in order. */
  ask: z
    .array(z.object({ key: z.string().max(120), label: z.string().max(160), hint: z.string().max(1500).default(""), secret: z.boolean().default(false), long: z.boolean().default(false) }))
    .min(1)
    .max(20),
  /** 3 = three options for one field; 1 = one answer per field. */
  count: z.union([z.literal(1), z.literal(3)]).default(1),
  /** Options already shown, so "three more" gives new ones. */
  previous: z.array(z.string().max(2000)).max(9).default([]),
  /** Where the options are saved (review #500); default: kind + name + field. */
  bank: z.string().max(300).optional(),
});
export type FieldSuggestInput = z.input<typeof input>;
export type FieldSuggestResult = { ok: true; options: Record<string, string[]> } | { ok: false; error: string };

const schema = z.object({
  fields: z.array(
    z.object({
      key: z.string().describe("One of the field keys listed."),
      options: z.array(z.string().describe("The text for this field, ready to paste in.")),
    }),
  ),
});

/** Suggestions for one or more form fields (DM only). */
export async function suggestFields(raw: FieldSuggestInput): Promise<FieldSuggestResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Nothing to suggest from yet." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world) return { ok: false, error: "Only the world's DM can use AI here." };
  const campaignId = p.campaignId && world.campaigns.some((c) => c.id === p.campaignId) ? p.campaignId : world.campaigns[0]?.id;
  if (!campaignId) return { ok: false, error: "Make a campaign first." };
  const sources = await campaignSources(world.id, campaignId);
  const brief = await briefFor(world, campaignId, sources);
  const query = [p.name, p.summary, ...Object.values(p.known), ...p.ask.map((a) => a.label)].join(" ");
  const passages = rank(buildPassages(sources, "dm"), query, 10_000, 14);
  const { system, prompt } = fieldPrompt({ ...p, related: passages.length ? formatPassages(passages) : "" });
  const res = await runAi({ feature: "brainstorm", campaignId, system, brief, prompt, schema, effort: "low", maxTokens: p.count === 3 ? 2500 : 4000 });
  if (!res.ok) return res;
  const allowed = new Set(p.ask.map((a) => a.key));
  const options: Record<string, string[]> = {};
  for (const f of res.data.fields) {
    if (!allowed.has(f.key)) continue;
    const list = f.options
      .map((o) => o.trim().slice(0, 2000))
      .filter(Boolean)
      .slice(0, p.count);
    if (list.length) options[f.key] = list;
  }
  if (!Object.keys(options).length) return { ok: false, error: "The AI came back empty. Try again." };
  // Every option is kept, so asking the same thing again can reuse it (review #500).
  await rememberOptions({ worldId: world.id, kind: p.kind, name: p.name, bank: p.bank, ask: p.ask }, options).catch(() => {});
  return { ok: true, options };
}
