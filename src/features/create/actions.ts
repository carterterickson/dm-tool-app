"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { briefFor, campaignSources, dmWorld } from "@/features/ai/data";
import { buildPassages, formatPassages, rank } from "@/features/ai/retrieve";
import { readBody } from "@/features/lore/data";
import { saveLinks } from "@/features/lore/links";
import { newVisibility, splitFields, typeDef } from "@/features/lore/registry";
import { patchPrep } from "@/features/sessions/patch-prep";
import { newId, readPrep } from "@/features/sessions/prep";
import { requireUser } from "@/features/worlds/data";
import { connectedLine, mention, prepSectionFor } from "./plan";

const uuid = z.uuid();

const input = z.object({
  worldId: uuid,
  campaignId: uuid.optional(),
  type: z.string().regex(/^[a-z][a-z_]{1,30}$/),
  name: z.string().trim().max(200),
  summary: z.string().trim().max(500).default(""),
  status: z.string().trim().max(40).default(""),
  fields: z.record(z.string().max(60), z.string().max(2000)).default({}),
  links: z.array(uuid).max(12).default([]),
  /** The inbox idea this came from: its text moves to DM notes and the idea is filed. */
  from: uuid.optional(),
  /** Add the new entry to this session's prep. */
  session: uuid.optional(),
});

type Result = { ok: true; id: string; name: string } | { ok: false; error: string };

/** The guided add flow's Create: a new entry from a name, a few taps and one line. */
export async function createGuided(raw: z.input<typeof input>): Promise<Result> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Check the entry: " + (parsed.error.issues[0]?.message ?? "something is off") };
  const v = parsed.data;
  const def = typeDef(v.type);
  if (v.type === "inbox") return { ok: false, error: "Pick what kind of thing this is" };
  if (def.scope === "campaign" && !v.campaignId) return { ok: false, error: `Pick a campaign for this ${def.label.toLowerCase()}` };
  const name = v.name || `Unnamed ${def.label}`;
  try {
    const { supabase } = await requireUser();
    const known = new Set(def.fields.map((f) => f.key));
    const fields = splitFields(v.type, Object.fromEntries(Object.entries(v.fields).filter(([k, val]) => known.has(k) && val)));

    const { data: linked } = v.links.length
      ? await supabase.from("entities").select("id, name").eq("world_id", v.worldId).in("id", v.links)
      : { data: [] as { id: string; name: string }[] };
    const md = connectedLine(linked ?? []);

    let dmMd = "";
    let fromId: string | undefined;
    if (v.from) {
      const { data: idea, error: ideaError } = await supabase.from("entities").select("name, body").eq("id", v.from).eq("type", "inbox").eq("world_id", v.worldId).maybeSingle();
      if (ideaError) return { ok: false, error: "Couldn't read the idea. Try again." };
      // Only an idea we copied from this world gets filed away below.
      if (idea) {
        dmMd = `From an idea: ${readBody(idea.body).md || idea.name}`;
        fromId = v.from;
      }
    }

    // The session's prep gets the entry only if the session is in this world and, for
    // campaign entries, in the campaign the entry was saved to.
    const campaignId = def.scope === "campaign" ? (v.campaignId ?? null) : null;
    let session: { id: string; prep: unknown } | undefined;
    if (v.session) {
      const { data: s, error: se } = await supabase.from("sessions").select("id, prep, campaign_id").eq("id", v.session).maybeSingle();
      if (se) return { ok: false, error: "Couldn't read the session. Try again." };
      if (s && (!campaignId || s.campaign_id === campaignId)) {
        const { data: c } = await supabase.from("campaigns").select("id").eq("id", s.campaign_id).eq("world_id", v.worldId).maybeSingle();
        if (c) session = s;
      }
    }

    const { data, error } = await supabase
      .from("entities")
      .insert({
        world_id: v.worldId,
        campaign_id: campaignId,
        type: v.type,
        visibility: newVisibility(v.type),
        name,
        summary: v.summary,
        status: def.statuses.includes(v.status) ? v.status : (def.statuses[0] ?? ""),
        fields: fields.open,
        body: { md },
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    const id = data.id;

    if (dmMd || Object.keys(fields.dm).length) {
      const { error: e2 } = await supabase.from("entity_secrets").insert({ entity_id: id, world_id: v.worldId, body: { md: dmMd, fields: fields.dm } });
      if (e2) throw new Error(e2.message);
    }
    await saveLinks(id, v.type, md, dmMd, { ...fields.open, ...fields.dm }, def.fields);

    if (fromId) await supabase.from("entities").delete().eq("id", fromId).eq("type", "inbox").eq("world_id", v.worldId);

    if (session) {
      const prep = readPrep(session.prep);
      const sec = prep.sections.find((x) => x.key === prepSectionFor(v.type)) ?? prep.sections.find((x) => x.key === "scenes")!;
      sec.items.push({ id: newId(), text: [mention(name, id), v.summary].filter(Boolean).join(": "), done: false });
      sec.hidden = false;
      await patchPrep(session.id, { sections: prep.sections });
    }

    revalidatePath(`/w/${v.worldId}`, "layout");
    return { ok: true, id, name };
  } catch (e) {
    console.error(e);
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't save that. Try again." };
  }
}

const suggestInput = z.object({
  worldId: uuid,
  campaignId: uuid.optional(),
  type: z.string().regex(/^[a-z][a-z_]{1,30}$/),
  name: z.string().trim().max(200).default(""),
  picks: z.string().max(1000).default(""),
});
const linesSchema = z.object({ lines: z.array(z.string().describe("One sentence, under 160 characters.")) });

/** Three one-line hooks for a new entry, grounded in the world's notes. Uses the brainstorm budget. */
export async function suggestLines(raw: z.input<typeof suggestInput>): Promise<{ ok: true; lines: string[] } | { ok: false; error: string }> {
  const parsed = suggestInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Nothing to suggest from yet." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world) return { ok: false, error: "Only the world's DM can use AI here." };
  const campaignId = p.campaignId && world.campaigns.some((c) => c.id === p.campaignId) ? p.campaignId : world.campaigns[0]?.id;
  if (!campaignId) return { ok: false, error: "Make a campaign first." };
  const def = typeDef(p.type);
  const sources = await campaignSources(world.id, campaignId);
  const brief = await briefFor(world, campaignId, sources);
  const passages = rank(buildPassages(sources, "dm"), `${p.name} ${p.picks}`, 8000, 12);
  const res = await runAi({
    feature: "brainstorm",
    campaignId,
    system: `Suggest the one-line summary for a new entry the DM is adding. The summary is what the DM sees on every list and card, so it must say what makes this one worth remembering at the table.
- One sentence under 160 characters. Concrete, specific to this world, ties to an existing name or thread where it fits.
- Three clearly different takes: different angle or role in the story.`,
    brief,
    prompt: [
      passages.length ? `<related_notes>\n${formatPassages(passages)}\n</related_notes>` : "",
      `<new_entry type="${def.label}">\nName: ${p.name || "(no name yet)"}${p.picks ? `\nPicked so far: ${p.picks}` : ""}\n</new_entry>`,
      `The summary should answer: ${def.summaryHint || "what this is"}.`,
    ].filter(Boolean).join("\n\n"),
    schema: linesSchema,
    effort: "low",
    maxTokens: 2000,
  });
  if (!res.ok) return res;
  return { ok: true, lines: res.data.lines.map((l) => l.trim().slice(0, 300)).filter(Boolean).slice(0, 3) };
}
