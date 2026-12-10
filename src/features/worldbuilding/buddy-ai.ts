"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { campaignSources, dmWorld } from "@/features/ai/data";
import { buildPassages, formatPassages, rank, type SourceEntity } from "@/features/ai/retrieve";
import { saveLinks } from "@/features/lore/links";
import { typeDef } from "@/features/lore/registry";
import { requireUser } from "@/features/worlds/data";
import { BUDDY_TYPES, RULE_TOPIC_KEYS, RULE_TOPICS, RULE_TYPE, ruleTopic, type Draft } from "./buddy";

// The buddy's AI calls (switch plan Stage 6), all DM-only and server-side. Nothing here
// becomes lore on its own: ideas and sorted entries go back to the DM's canon check, and
// drafted world rules wait as "draft" until the DM confirms each one.

const NIL = "00000000-0000-0000-0000-000000000000";
const TYPE_KEYS = BUDDY_TYPES.map((t) => t.key) as [string, ...string[]];

const SYSTEM = `You help a tabletop DM build their own homebrew world.
Ground everything in the world notes provided: reuse names, places, factions and truths where they fit, never contradict them, and match the world's naming style and tone.
Never copy text from published books or settings. Keep it short and usable at the table.`;

/** Names already used in the world, so "a new …" never comes back as an existing entry. */
function takenNames(entities: { name: string; type: string }[], max = 200): string {
  const names = [...new Set(entities.filter((e) => !["inbox", "block", "campaign_guide", "setting"].includes(e.type)).map((e) => e.name.trim()).filter(Boolean))].slice(0, max);
  return names.length ? `Names already taken (each option needs a new name, not one of these and not an existing person's first name): ${names.join("; ")}` : "";
}

/** The world's notes the model reads, as passages ranked for one request. */
async function grounding(worldId: string, query: string, budget = 20_000) {
  const world = await dmWorld(worldId);
  if (!world) return null;
  const campaignId = world.campaigns[0]?.id;
  const sources = await campaignSources(world.id, campaignId ?? NIL);
  const passages = rank(buildPassages(sources, "dm"), query, budget, 30);
  return { world, campaignId, sources, passages };
}

const rulesText = (entities: SourceEntity[]) =>
  entities
    .filter((e) => e.type === RULE_TYPE && e.status === "confirmed")
    .map((e) => `- [${e.fields.topic ?? "other"}] ${e.summary || e.name}${e.fields.exceptions ? ` (exceptions: ${e.fields.exceptions})` : ""}`)
    .join("\n");

const draftSchema = z.object({
  name: z.string().describe("A name that fits the world's naming style."),
  summary: z.string().describe("One sentence the players could hear."),
  details: z.string().describe("Up to 100 words, ready to use at the table. Markdown allowed."),
  secret: z.string().describe("One DM-only secret or twist tied to something already in the world. Empty if none fits."),
});

const ideasInput = z.object({
  worldId: z.uuid(),
  type: z.enum(TYPE_KEYS),
  prompt: z.string().trim().max(500).default(""),
  about: z.uuid().optional(),
});

export type IdeasResult = { ok: true; options: Draft[] } | { ok: false; error: string };

/** "Give me 3 options": three clearly different takes on one new entry. */
export async function buddyIdeas(raw: z.input<typeof ideasInput>): Promise<IdeasResult> {
  const parsed = ideasInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Check the request: a type and up to 500 characters." };
  const p = parsed.data;
  const def = typeDef(p.type);
  const g = await grounding(p.worldId, `${p.prompt} ${def.label}`);
  if (!g) return { ok: false, error: "Only the world's DM can brainstorm." };
  const about = p.about ? g.sources.entities.find((e) => e.id === p.about) : undefined;
  const rules = rulesText(g.sources.entities);
  const prompt = [
    `World: ${g.world.name}.`,
    rules ? `World rules (never break these):\n${rules}` : "",
    about ? `This is about an existing entry, ${about.name} (${about.type}): ${about.summary}\n${about.md.slice(0, 3000)}` : "",
    g.passages.length ? `Related world notes:\n${formatPassages(g.passages)}` : "The world has few notes yet.",
    // A new entry must not reuse a name already in the world (judge run, Dec 10: it offered an existing NPC as new).
    !about ? takenNames(g.sources.entities) : "",
    `Give 3 clearly different options for ${about ? `more about ${about.name}` : `a new ${def.label.toLowerCase()}`}${def.summaryHint ? ` (${def.summaryHint.toLowerCase()})` : ""}. Vary angle, tone and scale.${p.prompt ? ` The DM says: "${p.prompt}"` : ""}`,
  ].filter(Boolean).join("\n\n");
  const res = await runAi({ feature: "worldbuild", campaignId: g.campaignId, system: SYSTEM, prompt, schema: z.object({ options: z.array(draftSchema) }), effort: "low", maxTokens: 6000 });
  if (!res.ok) return res;
  return { ok: true, options: res.data.options.slice(0, 3).map((o) => ({ type: p.type, name: o.name.trim().slice(0, 200), summary: o.summary.trim().slice(0, 500), details: o.details.trim(), secret: o.secret.trim() })) };
}

const canonInput = z.object({
  worldId: z.uuid(),
  draft: z.object({ type: z.string().max(40), name: z.string().max(200), summary: z.string().max(500), details: z.string().max(8000).default(""), secret: z.string().max(4000).default("") }),
});
const canonSchema = z.object({
  breaks: z.array(z.object({ rule: z.string().describe("The world rule or established fact it breaks, quoted short."), why: z.string().describe("One sentence: how the idea breaks it."), fix: z.string().describe("One sentence: the smallest change that keeps the idea.") })),
  new_rules: z.array(z.object({ topic: z.enum(RULE_TOPIC_KEYS as [string, ...string[]]), rule: z.string().describe("The world-wide law this idea sets, in one sentence.") })),
});
export type CanonAi = { ok: true; breaks: z.infer<typeof canonSchema>["breaks"]; newRules: { topic: string; rule: string }[] } | { ok: false; error: string };

/** The AI half of the canon check: world-rule and established-fact breaks, and new rules the idea sets. */
export async function buddyCanon(raw: z.input<typeof canonInput>): Promise<CanonAi> {
  const parsed = canonInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Nothing to check." };
  const d = parsed.data.draft;
  const g = await grounding(parsed.data.worldId, `${d.name} ${d.summary} ${d.details}`, 14_000);
  if (!g) return { ok: false, error: "Only the world's DM can check canon." };
  const rules = rulesText(g.sources.entities);
  const prompt = [
    `World: ${g.world.name}.`,
    rules ? `Confirmed world rules:\n${rules}` : "No world rules confirmed yet.",
    g.passages.length ? `Established world notes:\n${formatPassages(g.passages)}` : "",
    `New idea (${typeDef(d.type).label}): ${d.name}\n${d.summary}\n${d.details}${d.secret ? `\nDM secret: ${d.secret}` : ""}`,
    `List only real contradictions with the rules or notes above: the idea states something the notes say is false. Something the idea merely could allow is not a contradiction ("anything for sale" doesn't break "no gunpowder"). None is a fine answer. Then list any world-wide law this idea states that isn't a rule yet (most ideas set none).`,
  ].filter(Boolean).join("\n\n");
  const res = await runAi({ feature: "worldbuild", campaignId: g.campaignId, system: SYSTEM, prompt, schema: canonSchema, effort: "low", maxTokens: 3000 });
  if (!res.ok) return res;
  return { ok: true, breaks: res.data.breaks.slice(0, 4), newRules: res.data.new_rules.slice(0, 2) };
}

const sortInput = z.object({ worldId: z.uuid(), text: z.string().trim().min(3).max(12_000) });
export type SortResult = { ok: true; entries: Draft[] } | { ok: false; error: string };

/** Free writing → separate entries, each with a type, name and summary. */
export async function buddySort(raw: z.input<typeof sortInput>): Promise<SortResult> {
  const parsed = sortInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Write a little more first." };
  const p = parsed.data;
  const g = await grounding(p.worldId, p.text, 10_000);
  if (!g) return { ok: false, error: "Only the world's DM can do this." };
  const schema = z.object({ entries: z.array(draftSchema.extend({ type: z.enum(TYPE_KEYS).describe("The entry type.") })) });
  const prompt = [
    `World: ${g.world.name}.`,
    `Entry types: ${BUDDY_TYPES.map((t) => `${t.key} (${t.label})`).join(", ")}.`,
    g.passages.length ? `Existing notes (don't make an entry for something that already exists; mention it by name instead):\n${formatPassages(g.passages)}` : "",
    `The DM free-wrote this. Split it into separate world entries: one per person, place, group, thing or idea. Keep the DM's own words and names; don't invent beyond light tidying. Put anything the players shouldn't know in secret.\n\n<free_writing>\n${p.text}\n</free_writing>`,
  ].filter(Boolean).join("\n\n");
  const res = await runAi({ feature: "worldbuild", campaignId: g.campaignId, system: SYSTEM, prompt, schema, effort: "low", maxTokens: 8000 });
  if (!res.ok) return res;
  return { ok: true, entries: res.data.entries.slice(0, 12).map((e) => ({ type: e.type, name: e.name.trim().slice(0, 200), summary: e.summary.trim().slice(0, 500), details: e.details.trim(), secret: e.secret.trim() })) };
}

const rulesInput = z.object({ worldId: z.uuid(), topic: z.enum(RULE_TOPIC_KEYS as [string, ...string[]]).optional() });
export type DraftRulesResult = { ok: true; count: number } | { ok: false; error: string };

/** World rules drafted from existing lore. Saved as "draft" rules; the DM confirms each one. */
export async function draftWorldRules(raw: z.input<typeof rulesInput>): Promise<DraftRulesResult> {
  const parsed = rulesInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Pick a topic." };
  const p = parsed.data;
  const topics = p.topic ? [ruleTopic(p.topic)!] : [...RULE_TOPICS];
  const g = await grounding(p.worldId, topics.flatMap((t) => [t.label, ...t.words]).join(" "), 24_000);
  if (!g) return { ok: false, error: "Only the world's DM can draft world rules." };
  const existing = g.sources.entities.filter((e) => e.type === RULE_TYPE && e.status !== "retired");
  const byName = new Map(g.sources.entities.map((e) => [e.name.toLowerCase(), e]));
  const schema = z.object({
    rules: z.array(z.object({
      topic: z.enum(RULE_TOPIC_KEYS as [string, ...string[]]),
      rule: z.string().describe("The law of the world in one plain sentence."),
      based_on: z.array(z.string()).describe("Exact names of the entries this comes from."),
    })),
  });
  const prompt = [
    `World: ${g.world.name}.`,
    existing.length ? `Rules already written (don't repeat):\n${existing.map((e) => `- [${e.fields.topic}] ${e.summary || e.name}`).join("\n")}` : "",
    g.passages.length ? `World notes:\n${formatPassages(g.passages)}` : "The world has few notes yet.",
    `Draft world rules for: ${topics.map((t) => `${t.key} (${t.ask})`).join("; ")}.\nOnly state what the notes already imply; up to 2 rules per topic; skip a topic the notes say nothing about. Each rule must name the entries it comes from.`,
  ].filter(Boolean).join("\n\n");
  const res = await runAi({ feature: "worldbuild", campaignId: g.campaignId, system: SYSTEM, prompt, schema, effort: "medium", maxTokens: 6000 });
  if (!res.ok) return res;
  const rows = res.data.rules.slice(0, 14).map((r) => {
    const sources = r.based_on.map((n) => byName.get(n.trim().toLowerCase())).filter((e): e is SourceEntity => Boolean(e));
    const text = r.rule.trim().slice(0, 500);
    return {
      world_id: p.worldId,
      type: RULE_TYPE,
      name: text.length > 80 ? `${text.slice(0, 77).trimEnd()}…` : text,
      summary: text,
      status: "draft",
      visibility: "dm" as const,
      fields: { topic: r.topic, based_on: sources.map((e) => `@[${e.name.replace(/[[\]]/g, "")}](${e.id})`).join(", ") },
      tags: ["ai-draft"],
    };
  });
  if (!rows.length) return { ok: true, count: 0 };
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("entities").insert(rows).select("id, fields");
  if (error) return { ok: false, error: error.message };
  // "Based on" links show on the source entries too.
  const defs = typeDef(RULE_TYPE).fields;
  await Promise.all(data.map((d) => saveLinks(d.id, RULE_TYPE, "", "", d.fields as Record<string, string>, defs)));
  revalidatePath(`/w/${p.worldId}`, "layout");
  return { ok: true, count: rows.length };
}

