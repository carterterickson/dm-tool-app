"use server";

import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { campaignSources, dmWorld } from "@/features/ai/data";
import { entryText } from "@/features/ai/brief";
import { buildPassages } from "@/features/ai/retrieve";
import type { Answers, ModelKind } from "./catalog";
import { ABOUT_A_BODY, dropBorrowed, mentionLines, nameWords, placeOnly, tagFor, wikiFillFields } from "./wiki-fill-fields";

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
  // Other entries and recaps that name it: only their lines that name it, each tagged with what the
  // text is about (review #528/#529), so a place's own look never becomes the character's.
  const words = nameWords(entry.name);
  const types = new Map(sources.entities.map((e) => [e.id, e.type]));
  const body = ABOUT_A_BODY.has(p.kind as ModelKind);
  const snippets = buildPassages(sources, "dm")
    .filter((x) => x.id !== entry.id && !x.label.endsWith("(DM notes)"))
    .map((x) => ({ x, tag: tagFor(x.kind, types.get(x.id)), lines: mentionLines(x.text, words, p.entityId) }))
    .filter((m) => m.lines.length)
    .slice(0, 12);
  const tagged = snippets.map((m) => `[${m.tag}: ${m.x.label}] ${m.lines.join(" ").slice(0, 600)}`).join("\n");
  const fields = wikiFillFields(p.kind as ModelKind);
  const describe = (f: { key: string; label: string; hint?: string }) =>
    `${f.label}${f.hint ? `. Example of the style: ${f.hint.split("\n")[0]}` : ""}${body && f.key === "mood" ? `. Only light or effects ON ${entry.name} (a glow, a lit lantern they hold, smoke from their pipe), from the <entry> text. Never a room's or place's atmosphere.` : ""}`;
  const schema = z.object(Object.fromEntries(fields.map((f) => [f.key, z.string().describe(describe(f))])));
  const res = await runAi({
    feature: "picture",
    campaignId,
    system: "Fill a 3D model or picture request from the DM's wiki, so the DM doesn't type what the wiki already says.",
    prompt: [
      `<entry>\n${own}\n</entry>`,
      tagged
        ? `<lines_that_mention_it>\nEach line starts with a tag saying what the text is about: [setting] = a place ${entry.name} is linked to, [other] = another person or thing, [story] = session notes.\n${tagged}\n</lines_that_mention_it>`
        : "",
      body
        ? `Fill each field ONLY with what the notes say about ${entry.name}'s OWN look: body, face, hair, clothes, gear, wear, pose, and light or effects on them. A [setting] line describes the place, not ${entry.name}: never copy its walls, weather, sounds or mood into any field. Leave a field as an empty string when the notes don't say. Never invent details. Short phrases in the DM's words; for "one per line" fields, one item per line.`
        : `Fill each field ONLY with what these notes say or clearly show about ${entry.name}'s look, build, materials, size, condition or surroundings. Leave a field as an empty string when the notes don't say. Never invent details. Short phrases in the DM's words; for "one per line" fields, one item per line.`,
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
  if (!body) return { ok: true, answers };
  // A check after the AI: lines that read like a linked place's text, not the entry's, are dropped.
  // Only the place's own text: its lines that name the entry describe the entry, so they stay (Codex on #544).
  const settings = snippets
    .filter((m) => m.tag === "setting")
    .map((m) => placeOnly(m.x.text, words, p.entityId))
    .join("\n");
  return { ok: true, answers: dropBorrowed(answers, own, settings) };
}
