import "server-only";
import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { briefFor, campaignSources, dmWorld } from "@/features/ai/data";
import { buildPassages, formatPassages, rank } from "@/features/ai/retrieve";
import { BLOCK_TYPE_KEY, BLOCK_TYPES, blockVariant } from "@/features/blocks/catalog";
import { createGuided } from "@/features/create/actions";
import { openingName } from "./start";

/** Every type/variant pair the AI may pick from, e.g. "talk/bargain". */
const PAIRS = BLOCK_TYPES.flatMap((t) => t.variants.map((v) => `${t.key}/${v.key}`));

const schema = z.object({
  name: z.string().describe("The block's name: 2 to 6 words, like a scene title. No quotes."),
  kind: z.string().describe(`One of: ${PAIRS.join(", ")}`),
  read_aloud: z.string().describe("2 to 4 short sentences, ready to read out to the players."),
});

/**
 * The campaign's start situation as session 1's opening block (usage test pick, Dec 10): a Hook
 * block with the start situation as "What's going on" and a read-aloud draft. One AI call names it,
 * picks its type and drafts the read-aloud; without AI it still gets made, named from the text.
 */
export async function makeOpeningBlock(worldId: string, campaignId: string, start: string): Promise<{ id: string; name: string } | null> {
  const text = start.trim().slice(0, 2000);
  if (!text) return null;
  let name = openingName(text);
  let type = "story moment";
  let variant = "reveal";
  let readAloud = "";
  const world = await dmWorld(worldId);
  if (world && world.campaigns.some((c) => c.id === campaignId)) {
    const sources = await campaignSources(world.id, campaignId);
    const passages = rank(buildPassages(sources, "dm"), text, 8_000, 10);
    const brief = await briefFor(world, campaignId, sources);
    const res = await runAi({
      feature: "brainstorm",
      campaignId,
      brief,
      system:
        "You help a tabletop DM turn a campaign's opening into a scene they can run. Plain words, concrete, ready to say out loud. Reuse names from the notes; never contradict them. Never copy text from published books.",
      prompt: `World: ${world.name}.\n\n${passages.length ? `Campaign notes:\n${formatPassages(passages)}\n\n` : ""}How session 1 opens:\n${text}\n\nMake this the first scene of session 1. Name it, pick the kind of scene it is, and write its read-aloud for the moment play starts: 2 to 4 short sentences, second person plural, present tense. One thing they see, one they hear or smell, something moving, and one detail that invites a closer look. No secrets, nothing about what the characters feel or decide.`,
      schema,
      effort: "low",
      maxTokens: 1500,
    }).catch(() => null);
    if (res?.ok) {
      const [t, v] = res.data.kind.trim().split("/");
      if (blockVariant(t, v)) [type, variant] = [t, v];
      name = res.data.name.trim().replace(/^["“]|["”]$/g, "").slice(0, 120) || name;
      readAloud = res.data.read_aloud.trim().slice(0, 2000);
    }
  }
  const made = await createGuided({
    worldId,
    campaignId,
    type: BLOCK_TYPE_KEY,
    name,
    summary: text.slice(0, 500),
    status: "ready",
    fields: { block_type: type, variant, job: "hook", situation: text, ...(readAloud ? { read_aloud: readAloud } : {}) },
  });
  return made.ok ? { id: made.id, name: made.name } : null;
}
