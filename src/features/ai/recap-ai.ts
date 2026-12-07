"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { runAi } from "./client";
import { briefFor, campaignSources, dmCampaign } from "./data";
import {
  checkNames,
  cleanTranscript,
  extractSchema,
  formatPieces,
  MAX_TRANSCRIPT,
  pieces,
  recapMarkdown,
  toProposals,
  type DraftProposal,
  type Extract,
  type GlossaryEntry,
} from "./transcript";

const SYSTEM = `Turn a tabletop session transcript into notes for the DM: a recap, the key events, and proposed lore updates. The transcript comes from a phone's speech-to-text, so it has typos, crosstalk, rules talk and jokes; ignore everything that isn't the story.
- Use only what happens in the transcript. Never invent events, names or outcomes. Cite every item with the transcript refs where it happens, like T12.
- Speech-to-text garbles names. When the transcript clearly means a glossary entry, spell it the glossary's way. Put a name in new_entries only when it is clearly a new person, place, item or group.
- People at the table say their own names and their characters' names. Use the players list to turn "Sam rolled..." into what Brannoc did. Out-of-character talk is not in-world fact.
- The recap is for players who missed the session: past tense, the characters' names, short plain sentences, in the campaign's tone, ending with where things stand and what's unresolved.`;

const input = z.object({ campaignId: z.uuid(), sessionId: z.uuid(), transcript: z.string().min(1).max(MAX_TRANSCRIPT * 2) });

export type TranscriptDraft = {
  ok: true;
  recap: string;
  hasRecap: boolean;
  events: Extract["events"];
  proposals: DraftProposal[];
  names: { name: string; entry?: string; guess?: string }[];
  pieces: number;
  cost: number;
};

/** Transcript → recap, events and lore updates, all as drafts (F-11.03). Nothing is saved here. */
export async function draftFromTranscript(raw: z.input<typeof input>): Promise<TranscriptDraft | { ok: false; error: string }> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Paste or upload a transcript first." };
  const { campaignId, sessionId } = parsed.data;
  const text = cleanTranscript(parsed.data.transcript);
  if (text.length < 200) return { ok: false, error: "That transcript is too short to recap. Paste the whole session." };
  if (text.length > MAX_TRANSCRIPT) return { ok: false, error: `That transcript is over ${MAX_TRANSCRIPT.toLocaleString()} characters. Split it in two and run each half.` };
  const campaign = await dmCampaign(campaignId);
  if (!campaign) return { ok: false, error: "Only the campaign's DM can do this." };
  const { supabase } = await requireUser();
  const { data: session } = await supabase.from("sessions").select("id, number, title, recap, campaign_id").eq("id", sessionId).maybeSingle();
  if (!session || session.campaign_id !== campaignId) return { ok: false, error: "That session isn't in this campaign." };

  const sources = await campaignSources(campaign.worldId, campaignId);
  const glossary: GlossaryEntry[] = sources.entities
    .filter((e) => !["inbox", "lore"].includes(e.type))
    .slice(0, 800)
    .map((e) => ({ id: e.id, name: e.name, type: e.type, aliases: e.aliases }));
  const ps = pieces(text);
  const brief = await briefFor({ name: campaign.worldName }, campaignId, sources, "lite");
  const players = sources.entities
    .filter((e) => e.type === "pc" && (e.fields.player ?? "").trim())
    .map((e) => `${e.fields.player.trim()} plays ${e.name}`);

  const res = await runAi({
    feature: "recap",
    campaignId,
    system: SYSTEM,
    brief,
    prompt: [
      `Session ${session.number}${session.title ? `: ${session.title}` : ""}.`,
      players.length ? `Players: ${players.join("; ")}.` : "",
      `Glossary (name · type · also called):\n${glossary.map((g) => `${g.name} · ${g.type}${g.aliases.length ? ` · ${g.aliases.join(", ")}` : ""}`).join("\n")}`,
      `<transcript>\n${formatPieces(ps)}\n</transcript>`,
    ].filter(Boolean).join("\n\n"),
    schema: extractSchema,
    effort: "medium",
    maxTokens: 16000,
    timeoutMs: 270_000,
  });
  if (!res.ok) return res;

  const label = `Session ${session.number}`;
  return {
    ok: true,
    recap: recapMarkdown(res.data.recap),
    hasRecap: !!session.recap?.trim(),
    events: res.data.events.slice(0, 15),
    proposals: toProposals(res.data, glossary, ps, label),
    names: checkNames(res.data, glossary).map((c) => ({ name: c.name, entry: c.entry?.name, guess: c.guess?.name })),
    pieces: ps.length,
    cost: res.cost,
  };
}

const proposalInput = z.object({
  key: z.string().max(40),
  group: z.enum(["update", "new", "secret", "consequence"]),
  kind: z.enum(["new", "addition"]),
  target_id: z.uuid().nullable(),
  targetName: z.string().max(200).optional(),
  entity_type: z.string().regex(/^[a-z][a-z_]{1,30}$/),
  name: z.string().max(200),
  body: z.string().min(1).max(20000),
  cite: z.string().max(500),
  flag: z.string().max(300).optional(),
});
const saveInput = z.object({
  campaignId: z.uuid(),
  sessionId: z.uuid(),
  proposals: z.array(proposalInput).max(60),
  recap: z.string().max(20000).optional(),
});

/** Send the picked drafts to Approvals (source: transcript), and fill an empty recap. Never overwrites. */
export async function saveTranscriptDrafts(raw: z.input<typeof saveInput>): Promise<{ ok: true; sent: number; recapSaved: boolean } | { ok: false; error: string }> {
  const parsed = saveInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Those drafts couldn't be read. Try drafting again." };
  const p = parsed.data;
  const campaign = await dmCampaign(p.campaignId);
  if (!campaign) return { ok: false, error: "Only the campaign's DM can do this." };
  const { supabase } = await requireUser();
  const { data: session } = await supabase.from("sessions").select("id, recap, campaign_id").eq("id", p.sessionId).maybeSingle();
  if (!session || session.campaign_id !== p.campaignId) return { ok: false, error: "That session isn't in this campaign." };

  if (p.recap?.trim() && session.recap?.trim()) return { ok: false, error: "This session already has a recap, so nothing was changed. Copy the draft in by hand if you want it." };

  const rows = p.proposals
    .filter((x) => x.kind === "addition" ? !!x.target_id : x.name.trim().length > 0)
    .map((x) => ({
      campaign_id: p.campaignId,
      session_id: p.sessionId,
      source: "transcript" as const,
      kind: x.kind,
      target_id: x.kind === "addition" ? x.target_id : null,
      entity_type: x.entity_type,
      name: x.kind === "new" ? x.name.trim() : "",
      body: x.flag ? `${x.body}\n\n_Check: ${x.flag}_` : x.body,
      cite: x.cite,
      confidence: x.flag ? 0.5 : 0.8,
    }));
  if (rows.length) {
    const { error } = await supabase.from("proposals").insert(rows);
    if (error) return { ok: false, error: error.message };
  }
  let recapSaved = false;
  if (p.recap?.trim()) {
    const { error } = await supabase.from("sessions").update({ recap: p.recap.trim() }).eq("id", p.sessionId);
    if (error) return { ok: false, error: error.message };
    recapSaved = true;
  }
  const base = `/w/${campaign.worldId}/c/${p.campaignId}`;
  revalidatePath(`${base}/approvals`);
  revalidatePath(`${base}/s/${p.sessionId}/recap`);
  return { ok: true, sent: rows.length, recapSaved };
}
