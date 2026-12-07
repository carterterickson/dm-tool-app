"use server";

import { z } from "zod";
import { runAi } from "./client";
import { campaignSources, dmCampaign } from "./data";
import { buildPassages, formatPassages, rank, resolveCitations } from "./retrieve";

const input = z.object({ campaignId: z.uuid(), question: z.string().trim().min(3).max(500) });

const answerSchema = z.object({
  found: z.boolean().describe("False when the passages don't answer the question."),
  answer: z.string().describe("Two to six plain sentences. Put [ref] right after each claim, e.g. [E3] or [L12]."),
  citations: z
    .array(z.object({ ref: z.string(), quote: z.string().describe("A short exact phrase from that passage, under 25 words.") }))
    .describe("Every ref used in the answer."),
});

const SYSTEM = `Answer the DM's question about their own campaign, using only the passages provided. This is a lookup, not a brainstorm: accuracy beats creativity, and "your notes don't say" is a good answer.
Rules:
- Use only facts in the passages. Never invent names, events or lore, and never use outside knowledge of published settings.
- Cite every claim with the passage ref in square brackets, like [E3] or [S2] or [L7].
- If the passages don't answer the question, set found to false and say briefly what is missing, for example "Your notes don't say what the blacksmith told the party about the cult."
- If passages disagree, say so and cite both.
- Passages marked DM-only notes are secrets the players may not know; say so when you use one.
- Write plainly, in two to six short sentences.`;

export type AskCitation = { ref: string; quote: string; label: string; href: string };
export type AskResult =
  | { ok: true; found: boolean; answer: string; citations: AskCitation[]; cost: number; searched: number }
  | { ok: false; error: string };

/** "What did the blacksmith say about the cult?" answered from the campaign's own notes, with citations. */
export async function askCampaign(raw: { campaignId: string; question: string }): Promise<AskResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Ask a question between 3 and 500 characters." };
  const { campaignId, question } = parsed.data;
  const campaign = await dmCampaign(campaignId);
  if (!campaign) return { ok: false, error: "Only the campaign's DM can ask." };

  const sources = await campaignSources(campaign.worldId, campaignId);
  const passages = rank(buildPassages(sources, "dm"), question);
  if (!passages.length) {
    return { ok: true, found: false, answer: "Nothing in your notes mentions that. Try other words, like a name or place.", citations: [], cost: 0, searched: 0 };
  }

  const res = await runAi({
    feature: "ask",
    campaignId,
    system: SYSTEM,
    prompt: `Campaign: ${campaign.name} (world: ${campaign.worldName})\n\n<passages>\n${formatPassages(passages)}\n</passages>\n\nQuestion: ${question}`,
    schema: answerSchema,
    effort: "low",
    maxTokens: 4000,
  });
  if (!res.ok) return res;

  const base = `/w/${campaign.worldId}`;
  const cites = resolveCitations(res.data.citations, passages).map((c) => ({
    ref: c.ref,
    quote: c.quote,
    label: c.passage.label,
    href: c.passage.kind === "entity" ? `${base}/lore/${c.passage.id}` : `${base}/c/${campaignId}/s/${c.passage.sessionId}/log`,
  }));
  return { ok: true, found: res.data.found, answer: res.data.answer, citations: cites, cost: res.cost, searched: passages.length };
}
