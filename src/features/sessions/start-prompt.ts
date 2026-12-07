// The job and request for strong-start pitches (start-ai.ts). Pure, so it is unit-tested.

import type { StartPlan } from "./plan";

export type StartPitch = StartPlan;

export type StartPromptInput = {
  block: { name: string; summary: string; kind: string } | null;
  lastTime: string[];
  threads: string[];
  spotlight: { name: string; goal: string; moment: string }[];
  world: string[];
  previous: string[];
  related: string;
};

export function startPrompt(p: StartPromptInput): { system: string; prompt: string } {
  const system = `The DM is preparing tonight's strong start: the first minutes of the session. Pitch three openings.
A strong start passes four tests:
1. It starts mid-action: something is already happening when the scene opens, and it needs the PCs now. No travel, no waking up, no "you are in a tavern".
2. It ties to last time: it grows out of an open thread or what the PCs did last session.
3. It hooks a spotlight PC: it touches that character's goal, past or bond by name.
4. It forces a choice within two minutes of play: two or three real options, each with a cost.
Rules:
- The three pitches must be genuinely different: different situation, different thread or PC, different kind of pressure (danger, a visitor with news, a consequence landing, a strange sight).
- If tonight's first block is given, every pitch leads into it.
- Use exact names from the campaign for people, places, factions and threads. Invent only small things (a servant, a smell, a knife wound).
- Concrete and short: the DM reads these at a glance. No "perhaps", no stage directions about what the players feel or do.`;
  const prompt = [
    p.related ? `<related_notes>\n${p.related}\n</related_notes>` : "",
    p.block ? `<first_block>\n${p.block.name}${p.block.kind ? ` (${p.block.kind})` : ""}${p.block.summary ? `\n${p.block.summary}` : ""}\n</first_block>` : "",
    p.lastTime.length ? `<last_time>\n${p.lastTime.map((x) => `- ${x}`).join("\n")}\n</last_time>` : "",
    p.threads.length ? `<open_threads>\n${p.threads.map((x) => `- ${x}`).join("\n")}\n</open_threads>` : "",
    p.spotlight.length ? `<spotlight_tonight>\n${p.spotlight.map((s) => `- ${s.name}${s.goal ? `: goal ${s.goal}` : ""}${s.moment ? `; planned moment: ${s.moment}` : ""}`).join("\n")}\n</spotlight_tonight>` : "",
    p.world.length ? `<world_this_week>\n${p.world.map((x) => `- ${x}`).join("\n")}\n</world_this_week>` : "",
    p.previous.length ? `<already_offered>\nThe DM saw these and wants different ones:\n${p.previous.map((x) => `- ${x}`).join("\n")}\n</already_offered>` : "",
    "Return three pitches.",
  ]
    .filter(Boolean)
    .join("\n\n");
  return { system, prompt };
}
