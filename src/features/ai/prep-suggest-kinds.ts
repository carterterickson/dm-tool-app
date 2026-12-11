// Prep "Suggest" (the three-pass prep and the older checklist steps): what to ask the AI for at each step. Pure, so it is unit-tested.

import { plainText } from "@/lib/markdown";
import { STEP_GUIDE } from "@/features/sessions/prep";

/** What one suggestion should be, per step. Each answer becomes one checklist line. */
export const STEP_ASK: Record<string, string> = {
  look_back: "a fallout line: something the PCs changed last time and how the world reacts to it",
  characters: "a spotlight plan for one PC: which of their goals moves this session and what stands in its way",
  world_turn: "a faction or villain move this week toward its goal, touching people, places or things tied to the PCs' goals; say whether it hits the PCs directly or happens in the background",
  blocks: "a block for tonight: its type (fight, chase, talk, investigate, explore, travel, puzzle, trap, heist, downtime or story moment), a one-line situation, and its job (hook, obstacle, reveal, showdown or breather)",
  deepen: "a read-aloud box of at most 4 sentences for one of tonight's blocks that ends where the players react and never says what they feel or do",
  idea_shelf: "a way to bring one parked idea or player request into this session, small enough to fit",
  strong_start: "an opening that starts in the middle of action, a choice or a strange sight, with the first line the DM says",
  scenes: "a situation written as a yes or no question, built where a PC goal collides with an NPC or faction goal, tagged (likely), (possible) or (unlikely)",
  secrets: "a one-sentence secret or clue that can land wherever the players go",
  locations:
    "a key place: three sensory details (smell, sound, touch), a read-aloud box of at most 4 sentences that ends where the players react and never says what they feel or do, and one thing they find if they look closer",
  npcs: "an NPC card: what they want in their own words, what makes them say yes or no, voice and mannerism, an opening line, and one reply for a likely player move",
  monsters: "an encounter for a likely fight with compendium monster names, or a reward tied to a PC goal with a +1 (a lead, a contact or a complication)",
  freeze_kit: "a freeze-kit line: five names that fit the world, or a complication that can drop into any scene",
  review: "one line from tonight's read-alouds or NPC lines worth rehearsing, rewritten so it is easy to say out loud: short sentences, plain words, the same facts",
};

export const SUGGEST_STYLES = {
  again: "different from the earlier options",
  weirder: "weirder and more surprising",
  darker: "darker and higher stakes",
  simpler: "simpler, easier to run at the table",
  pc: "tied directly to one of the player characters' goals",
} as const;
export type SuggestStyle = keyof typeof SUGGEST_STYLES;

export type StepContext = { key: string; title: string; items: string[] };

/** The user prompt for one Suggest call. Steps and items are trimmed so the prompt stays small. */
export function suggestPrompt(opts: {
  step: StepContext;
  others: StepContext[];
  count: number;
  style?: SuggestStyle;
  previous?: string[];
}) {
  const ask = STEP_ASK[opts.step.key] ?? `an item for the prep step "${opts.step.title}"`;
  const how = STEP_GUIDE[opts.step.key]?.how.join(" ") ?? "";
  const filled = opts.others
    .filter((s) => s.items.length)
    .map((s) => `${s.title}:\n${s.items.slice(0, 12).map((i) => `- ${i.slice(0, 300)}`).join("\n")}`)
    .join("\n\n")
    .slice(0, 8000);
  return [
    `Prep step: ${opts.step.title}. ${how}`,
    opts.step.items.length ? `Already in this step:\n${opts.step.items.slice(0, 20).map((i) => `- ${i.slice(0, 300)}`).join("\n")}` : "This step is empty so far.",
    filled ? `The rest of this session's prep so far:\n${filled}` : "",
    `Give ${opts.count} options, each ${ask}. Don't repeat what's already in the step.`,
    opts.style && opts.previous?.length ? `Earlier options:\n${opts.previous.map((p, i) => `#${i + 1} ${p}`).join("\n")}\nMake the new ones ${SUGGEST_STYLES[opts.style]}.` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/**
 * Look back must read the session played right before this one, not whatever ranks highest
 * (usage test, Dec 10: session 4 got Session 2's recap). Session 1 has no last time, so it asks
 * for where things stand as the campaign opens instead of inventing fallout.
 */
export function lastTime(sessions: { id: string; number: number; title: string; recap: string }[], sessionId?: string) {
  const now = sessions.find((s) => s.id === sessionId);
  if (!now) return "";
  const last = sessions.filter((s) => s.number < now.number).sort((a, b) => b.number - a.number)[0];
  if (!last)
    return `<last_time>\nThis is the first session: nothing has been played yet. Instead of fallout, each option is one line on where things stand as the campaign opens (from the pitch, the start situation and the PCs), something the DM can say or show at the start.\n</last_time>`;
  const recap = plainText(last.recap) || "(no recap written yet)";
  return `<last_time>\nThe session right before this one is Session ${last.number}${last.title ? `: ${last.title}` : ""}. Each option looks back at THIS session.\nRecap: ${recap.slice(0, 4000)}\n</last_time>`;
}
