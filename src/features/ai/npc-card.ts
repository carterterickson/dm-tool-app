"use server";

import { z } from "zod";
import { runAi } from "./client";
import { campaignSources, dmWorld } from "./data";
import { buildPassages, formatPassages, rank } from "./retrieve";

const input = z.object({
  worldId: z.uuid(),
  campaignId: z.uuid(),
  npcId: z.string().max(60).default(""),
  name: z.string().trim().max(200),
  want: z.string().max(400).default(""),
  yes: z.string().max(400).default(""),
  no: z.string().max(400).default(""),
  voice: z.string().max(400).default(""),
  /** "about": want, yes, no and voice. "lines": opening line, replies and the big moment. */
  part: z.enum(["about", "lines"]),
});

const about = z.object({
  want: z.string().describe("What they want right now, in their own words, one sentence."),
  yes: z.string().describe("What makes them say yes, starting with 'you' (e.g. 'you pay up front'). Under 80 characters."),
  no: z.string().describe("What makes them say no, starting with 'you'. Under 80 characters."),
  voice: z.string().describe("How they sound and one mannerism, under 80 characters."),
});
const lines = z.object({
  opening: z.string().describe("Their first line to the party, spoken, under 140 characters."),
  replies: z.array(z.string().describe("'If they <do something>: \"<spoken reply>\"', under 140 characters.")),
  moment: z.string().describe("The one line for their big moment, spoken, under 160 characters."),
});

export type NpcCardAi =
  | { ok: true; part: "about"; want: string; yes: string; no: string; voice: string }
  | { ok: true; part: "lines"; opening: string; replies: string; moment: string }
  | { ok: false; error: string };

/** Fills an NPC card's "about them" fields or its lines from the world's notes (DM only). */
export async function npcCardAi(raw: z.input<typeof input>): Promise<NpcCardAi> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Pick an NPC first." };
  const p = parsed.data;
  const world = await dmWorld(p.worldId);
  if (!world || !world.campaigns.some((c) => c.id === p.campaignId)) return { ok: false, error: "Only the world's DM can use AI here." };
  const sources = await campaignSources(world.id, p.campaignId);
  const passages = rank(buildPassages(sources, "dm"), `${p.name} ${p.want}`, 12_000, 16);
  const known = [p.want && `Wants: ${p.want}`, p.yes && `Says yes if: ${p.yes}`, p.no && `Says no if: ${p.no}`, p.voice && `Voice: ${p.voice}`].filter(Boolean).join(". ");
  const ask =
    p.part === "about"
      ? "Fill in the NPC card: what they want, what makes them say yes, what makes them say no, and how they sound. Keep anything the DM already wrote and build on it."
      : "Write their opening line, three replies to things players often do, and the line for their big moment. Spoken, short sentences, in their voice. Never say what the players feel or do.";
  const call = {
    feature: "prep" as const,
    campaignId: p.campaignId,
    system: "You help a tabletop DM prep an NPC for their next session, in their own homebrew world. Ground everything in the world notes and reuse existing names. Never copy published settings.",
    prompt: [`World: ${world.name}.`, passages.length ? `Related notes:\n${formatPassages(passages)}` : "No related notes yet.", `NPC: ${p.name}. ${known}`, ask].join("\n\n"),
    effort: "low" as const,
    maxTokens: 2000,
  };
  const t = (s: string, n = 300) => s.trim().slice(0, n);
  if (p.part === "about") {
    const res = await runAi({ ...call, schema: about });
    if (!res.ok) return res;
    const d = res.data;
    return { ok: true, part: "about", want: t(d.want), yes: t(d.yes), no: t(d.no), voice: t(d.voice) };
  }
  const res = await runAi({ ...call, schema: lines });
  if (!res.ok) return res;
  const d = res.data;
  return { ok: true, part: "lines", opening: t(d.opening), replies: d.replies.slice(0, 3).map((r) => t(r)).join("\n"), moment: t(d.moment) };
}
