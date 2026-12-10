import "server-only";
import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { briefFor, campaignSources, dmWorld } from "@/features/ai/data";
import { buildPassages, formatPassages, rank } from "@/features/ai/retrieve";
import { typeDef } from "@/features/lore/registry";
import { draftableFields } from "./plan";

export type Draft = { ok: true; fields: Record<string, string>; notes: string; dmNotes: string; cost: number } | { ok: false; error: string };

const schema = z.object({
  fields: z.array(z.object({ key: z.string().describe("One of the field keys listed."), value: z.string().describe("The field's text. Short and usable at the table.") })),
  notes: z.string().describe("One to three sentences for the entry's open page: only what people in the world could know. Markdown allowed. Empty if the entry already has notes."),
  dm_notes: z.string().describe("Two to four sentences only the DM sees: why it matters now, what's really going on, and one thing that could happen with it next session."),
});

/**
 * "Draft the rest with AI" (guided add, step 4): text for the entry's empty fields, grounded in
 * the world's notes. Nothing is saved here; the edit form shows it and the DM presses Save.
 */
export async function draftRest(input: {
  worldId: string;
  campaignId: string | null;
  type: string;
  name: string;
  summary: string;
  fields: Record<string, string>;
  hasNotes: boolean;
}): Promise<Draft> {
  const world = await dmWorld(input.worldId);
  if (!world) return { ok: false, error: "Only the world's DM can use AI here." };
  const campaignId = input.campaignId && world.campaigns.some((c) => c.id === input.campaignId) ? input.campaignId : world.campaigns[0]?.id;
  if (!campaignId) return { ok: false, error: "Make a campaign first." };
  const def = typeDef(input.type);
  const empty = draftableFields(input.type).filter((f) => !input.fields[f.key]?.trim());
  if (!empty.length && input.hasNotes) return { ok: true, fields: {}, notes: "", dmNotes: "", cost: 0 };

  const sources = await campaignSources(world.id, campaignId);
  const brief = await briefFor(world, campaignId, sources);
  const known = Object.entries(input.fields).filter(([, v]) => v).map(([k, v]) => `${def.fields.find((f) => f.key === k)?.label ?? k}: ${v}`);
  const passages = rank(buildPassages(sources, "dm"), `${input.name} ${input.summary} ${known.join(" ")}`, 12_000, 16);
  const res = await runAi({
    feature: "brainstorm",
    campaignId,
    system: `Flesh out a new entry the DM just added to their world. Fill only the empty fields listed, so the entry is ready to use at the table.
- Everything must agree with what the DM already decided for this entry and with the related notes. Connect it to at least one existing person, place, faction or thread by exact name, and where it fits, to a player character.
- Follow each field's hint. Short fields get a phrase or one sentence; long fields get two to four short lines.
- Fields marked [DM only] are secrets the players won't see: put the real truth there.
- Notes go on the entry's open page, which players can read once the DM shares it: one to three sentences of what people in the world could know. Never put a secret, a plan, who is really behind something, or what could happen next session in the notes.
- DM notes are only for the DM: why it matters now, the real truth, and one thing that could happen with it next session.`,
    brief,
    prompt: [
      passages.length ? `<related_notes>\n${formatPassages(passages)}\n</related_notes>` : "",
      `<new_entry type="${def.label}">\n${input.name}${input.summary ? `: ${input.summary}` : ""}${known.length ? `\nAlready decided:\n${known.join("\n")}` : ""}\n</new_entry>`,
      `<fields_to_fill>\n${empty.map((f) => `${f.key}: ${f.label}${f.hint ? ` (${f.hint})` : ""}${f.dm ? " [DM only]" : ""}`).join("\n")}\n</fields_to_fill>`,
      input.hasNotes ? "Leave notes empty. Write DM notes." : "Also write notes for the page and DM notes.",
    ]
      .filter(Boolean)
      .join("\n\n"),
    schema,
    effort: "low",
    maxTokens: 4000,
  });
  if (!res.ok) return res;
  const allowed = new Set(empty.map((f) => f.key));
  const fields = Object.fromEntries(res.data.fields.filter((f) => allowed.has(f.key) && f.value.trim()).map((f) => [f.key, f.value.trim().slice(0, 2000)]));
  return { ok: true, fields, notes: input.hasNotes ? "" : res.data.notes.trim().slice(0, 4000), dmNotes: res.data.dm_notes.trim().slice(0, 4000), cost: res.cost };
}
