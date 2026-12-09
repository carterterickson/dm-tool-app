"use server";

import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { briefFor, campaignSources, dmWorld } from "@/features/ai/data";
import { buildPassages, formatPassages, rank } from "@/features/ai/retrieve";
import { campaignDate } from "@/features/story/campaign-date";
import { campaignClock } from "@/features/story/data";
import { readCalendar } from "@/features/worldbuilding/calendar";
import { requireUser } from "@/features/worlds/data";
import { relationshipPrompt } from "./relationship-ai-prompt";
import { KINDS } from "./relations";

const kindKeys = KINDS.map((k) => k.key) as [string, ...string[]];
const input = z.object({
  worldId: z.uuid(),
  from: z.uuid(),
  to: z.uuid(),
  kind: z.enum(kindKeys).nullable(),
  attitude: z.number().int().min(-3).max(3).nullable(),
  label: z.string().max(120).default(""),
  reverse: z.string().max(120).default(""),
  note: z.string().max(2000).default(""),
  previous: z.array(z.string().max(600)).max(9).default([]),
});
export type RelAiRequest = z.input<typeof input>;
export type RelOption = { kind: string; attitude: number; label: string; reverse: string; since: string; note: string };
export type RelAiResult = { ok: true; options: RelOption[] } | { ok: false; error: string };

const schema = z.object({
  options: z.array(
    z.object({
      kind: z.enum(kindKeys),
      attitude: z.number().int().describe("-3 to 3"),
      from_side: z.string(),
      other_side: z.string(),
      since: z.string(),
      note: z.string(),
    }),
  ),
});

/** Three ways two entries could know each other, each filling the whole form (note #432). DM only. */
export async function suggestRelationship(raw: RelAiRequest): Promise<RelAiResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success || parsed.data.from === parsed.data.to) return { ok: false, error: "Pick two different entries first." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world) return { ok: false, error: "Only the world's DM can use AI here." };
  const campaignId = world.campaigns[0]?.id;
  if (!campaignId) return { ok: false, error: "Make a campaign first." };
  const { supabase } = await requireUser();
  const [{ data: pair }, sources, clock] = await Promise.all([
    supabase.from("entities").select("id, name, type, summary").eq("world_id", world.id).in("id", [p.from, p.to]),
    campaignSources(world.id, campaignId),
    campaignClock(world.id, campaignId).catch(() => ({ calendar: null, sessions: [] })),
  ]);
  const one = (id: string) => {
    const e = pair?.find((x) => x.id === id);
    return { name: e?.name ?? "", type: e?.type ?? "entry", summary: (e?.summary ?? "").slice(0, 400) };
  };
  const from = one(p.from);
  const to = one(p.to);
  if (!from.name || !to.name) return { ok: false, error: "Couldn't find those two entries." };
  const months = clock.calendar ? readCalendar(clock.calendar).months.map((m) => m.name) : [];
  const today = clock.calendar ? campaignDate(clock.sessions, clock.calendar.today ?? "").text : "";
  const brief = await briefFor(world, campaignId, sources);
  const passages = rank(buildPassages(sources, "dm"), `${from.name} ${to.name}`, 10_000, 14);
  const { system, prompt } = relationshipPrompt({
    from,
    to,
    kind: p.kind ? (KINDS.find((k) => k.key === p.kind)?.label ?? p.kind) : null,
    attitude: p.attitude,
    label: p.label,
    reverse: p.reverse,
    note: p.note,
    today,
    months,
    related: passages.length ? formatPassages(passages) : "",
    previous: p.previous,
  });
  const res = await runAi({ feature: "brainstorm", campaignId, system, brief, prompt, schema, effort: "low", maxTokens: 2500 });
  if (!res.ok) return res;
  const options = res.data.options
    .map((o) => ({
      kind: p.kind ?? o.kind,
      attitude: p.attitude ?? Math.max(-3, Math.min(3, Math.round(o.attitude))),
      label: o.from_side.trim().slice(0, 120),
      reverse: o.other_side.trim().slice(0, 120),
      since: months.length ? o.since.trim().slice(0, 120) : "",
      note: o.note.trim().slice(0, 2000),
    }))
    .filter((o) => o.label)
    .slice(0, 3);
  if (!options.length) return { ok: false, error: "The AI came back empty. Try again." };
  return { ok: true, options };
}
