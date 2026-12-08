// Prompt and clean-up for "Make one for me" in Plan tonight (block-ai.ts). Pure, so it is unit-tested.

import { BLOCK_JOBS, BLOCK_TYPES } from "@/features/blocks/catalog";

export type BlockIdea = { name: string; type: string; variant: string; summary: string; why: string };

export type BlockIdeaPromptInput = {
  job: string;
  tonight: string[];
  threads: string[];
  spotlight: string[];
  situations: string[];
  wish: string;
  previous: string[];
  related: string;
};

const catalog = BLOCK_TYPES.map((t) => `- ${t.key}: ${t.blurb} Variants: ${t.variants.map((v) => v.key).join(", ")}`).join("\n");

export function blockIdeaPrompt(p: BlockIdeaPromptInput): { system: string; prompt: string } {
  const job = BLOCK_JOBS.find((j) => j.key === p.job);
  const system = `The DM is planning tonight's session as a list of blocks: reusable scenes, each with a type, a variant and a job. Pitch three blocks for the next slot.
Block types and their variants (use these keys exactly):
${catalog}
Rules:
- Every block does the slot's job${job ? ` (${job.label}: ${job.blurb})` : ""}.
- Each grows out of the campaign: an open thread, a spotlight PC's goal, or a situation already in play. Use exact names for people, places, factions and threads; invent only small things.
- The three are genuinely different: different types, different threads or PCs.
- Fit tonight's order: don't repeat a block already on the list, and vary the pace (not three fights in a row).
- Concrete and short. The summary says what happens and what's at stake, not what the players feel.`;
  const prompt = [
    p.related ? `<related_notes>\n${p.related}\n</related_notes>` : "",
    p.tonight.length ? `<tonight_so_far>\n${p.tonight.map((x, i) => `${i + 1}. ${x}`).join("\n")}\n</tonight_so_far>` : "",
    p.threads.length ? `<open_threads>\n${p.threads.map((x) => `- ${x}`).join("\n")}\n</open_threads>` : "",
    p.spotlight.length ? `<spotlight_tonight>\n${p.spotlight.map((x) => `- ${x}`).join("\n")}\n</spotlight_tonight>` : "",
    p.situations.length ? `<situations>\n${p.situations.map((x) => `- ${x}`).join("\n")}\n</situations>` : "",
    p.wish.trim() ? `<dm_wants>\n${p.wish.trim()}\n</dm_wants>` : "",
    p.previous.length ? `<already_offered>\nThe DM saw these and wants different ones:\n${p.previous.map((x) => `- ${x}`).join("\n")}\n</already_offered>` : "",
    `Return three blocks for the ${job?.label ?? "next"} slot.`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return { system, prompt };
}

/** Keep ideas with a known type; a variant the type doesn't have becomes its first variant. */
export function cleanIdeas(raw: BlockIdea[]): BlockIdea[] {
  return raw
    .map((x) => {
      const t = BLOCK_TYPES.find((b) => b.key === x.type.trim().toLowerCase() || b.label.toLowerCase() === x.type.trim().toLowerCase());
      if (!t) return null;
      const v = t.variants.find((b) => b.key === x.variant.trim().toLowerCase() || b.label.toLowerCase() === x.variant.trim().toLowerCase()) ?? t.variants[0];
      return { name: x.name.trim().slice(0, 120), type: t.key, variant: v.key, summary: x.summary.trim().slice(0, 500), why: x.why.trim().slice(0, 200) };
    })
    .filter((x): x is BlockIdea => !!x && !!x.name)
    .slice(0, 3);
}
