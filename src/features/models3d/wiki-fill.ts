"use server";

import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { campaignSources, dmWorld } from "@/features/ai/data";
import { entryText } from "@/features/ai/brief";
import { buildPassages, formatPassages } from "@/features/ai/retrieve";
import type { Answers, ModelKind } from "./catalog";
import { wikiFillFields } from "./wiki-fill-fields";

const input = z.object({
  worldId: z.uuid(),
  entityId: z.uuid(),
  kind: z.enum(["character", "creature", "building", "place", "artifact"]),
});

export type WikiFill = { ok: true; answers: Answers } | { ok: false; error: string };

/**
 * Note #516: fill the request's detail fields from what the wiki already says about the entry,
 * so nobody types it twice. The model or picture gets shown at the table, so DM-only fields and
 * secret notes stay out; the "Hidden details" card is the place for those.
 */
export async function wikiFill(raw: z.input<typeof input>): Promise<WikiFill> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Pick an entry first." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world) return { ok: false, error: "Only the world's DM can use AI here." };
  // Entries are world-wide; a campaign is only needed to load them. No campaign: nothing to read.
  const campaignId = world.campaigns[0]?.id;
  if (!campaignId) return { ok: true, answers: {} };
  const sources = await campaignSources(world.id, campaignId);
  const entry = sources.entities.find((e) => e.id === p.entityId);
  if (!entry) return { ok: true, answers: {} };
  const names = new Map(sources.entities.map((e) => [e.id, e.name]));
  const own = entryText({ ...entry, dmFields: {}, secret: "" }, names).slice(0, 4000);
  // Other entries and recaps that name it: a read-aloud line or a place note often says how it looks.
  const name = entry.name.toLowerCase();
  // "Ilse" alone counts as a mention of "Sister Ilse Thorne"; titles like "Sister" don't.
  const TITLES = new Set(["sister", "brother", "father", "mother", "lord", "lady", "captain", "master", "mistress", "king", "queen", "prince", "princess", "old", "the"]);
  const first = name.split(/[^a-z']+/).filter((w) => w.length > 3 && !TITLES.has(w));
  const mentions = buildPassages(sources, "dm")
    .filter((x) => x.id !== entry.id && !x.label.endsWith("(DM notes)") && (x.text.toLowerCase().includes(name) || x.text.includes(p.entityId) || first.some((w) => x.text.toLowerCase().includes(w))))
    .slice(0, 12);
  const fields = wikiFillFields(p.kind as ModelKind);
  const schema = z.object(Object.fromEntries(fields.map((f) => [f.key, z.string().describe(`${f.label}${f.hint ? `. Example of the style: ${f.hint.split("\n")[0]}` : ""}`)])));
  const res = await runAi({
    feature: "picture",
    campaignId,
    system: "Fill a 3D model or picture request from the DM's wiki, so the DM doesn't type what the wiki already says.",
    prompt: [
      `<entry>\n${own}\n</entry>`,
      mentions.length ? `<other_entries_that_mention_it>\n${formatPassages(mentions)}\n</other_entries_that_mention_it>` : "",
      `Fill each field ONLY with what these notes say or clearly show about ${entry.name}'s look, build, clothes, gear, size, condition, pose or surroundings. Leave a field as an empty string when the notes don't say. Never invent details. Short phrases in the DM's words; for "one per line" fields, one item per line.`,
    ].filter(Boolean).join("\n\n"),
    schema,
    effort: "low",
    maxTokens: 2000,
  });
  if (!res.ok) return res;
  const answers: Answers = {};
  for (const f of fields) {
    const v = String((res.data as Record<string, unknown>)[f.key] ?? "").trim();
    if (v) answers[f.key] = v.slice(0, f.kind === "long" ? 1200 : 300);
  }
  return { ok: true, answers };
}
