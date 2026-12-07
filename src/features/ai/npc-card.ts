"use server";

import { z } from "zod";
import { runAi } from "./client";
import { briefFor, campaignSources, dmWorld } from "./data";
import { entryText } from "./brief";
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
  const brief = await briefFor(world, p.campaignId, sources);
  const names = new Map(sources.entities.map((e) => [e.id, e.name]));
  const entry = sources.entities.find((e) => e.id === p.npcId) ?? sources.entities.find((e) => e.type === "npc" && e.name.toLowerCase() === p.name.toLowerCase());
  const passages = rank(buildPassages(sources, "dm"), `${p.name} ${entry?.summary ?? ""} ${p.want}`, 10_000, 14).filter((x) => x.id !== entry?.id);
  const known = [p.want && `Wants: ${p.want}`, p.yes && `Says yes if: ${p.yes}`, p.no && `Says no if: ${p.no}`, p.voice && `Voice: ${p.voice}`].filter(Boolean).join("\n");
  const ask =
    p.part === "about"
      ? `Fill in the NPC card. Keep anything the DM already wrote on the card and build on it; fill only what's missing or make it sharper.
- want: what they want right now, in their own spoken words, with a reason that comes from their notes or a faction they belong to.
- yes: the one thing that gets them to agree, starting with "you".
- no: the one thing that shuts them down, starting with "you".
- voice: how they sound and one physical habit an actor could do at the table.`
      : `Write their lines for the table, in their voice and the campaign's tone.
- opening: the first thing they say when the party walks up. It should show what they want.
- replies: exactly three, for the three things this party is most likely to do (judge from the PCs: threaten, charm, bribe, ask about a thread, lie). Format each as: If they <do something>: "<spoken reply>".
- moment: the line for their big moment this session, the one the players will quote later.
Spoken words only. Short sentences. Never say what the players feel or do.`;
  const call = {
    feature: "prep" as const,
    campaignId: p.campaignId,
    system: "Prep one NPC for the DM's next session as a quick-reference card they can play from without reading their notes.",
    brief,
    prompt: [
      entry ? `<npc_entry>\n${entryText(entry, names).slice(0, 4000)}\n</npc_entry>` : `NPC: ${p.name} (no lore entry yet).`,
      known ? `<card_so_far>\n${known}\n</card_so_far>` : "",
      passages.length ? `<related_notes>\n${formatPassages(passages)}\n</related_notes>` : "",
      ask,
    ].filter(Boolean).join("\n\n"),
    effort: "medium" as const,
    maxTokens: 4000,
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
