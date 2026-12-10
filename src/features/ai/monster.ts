"use server";

import { z } from "zod";
import type { MonsterData } from "@/features/compendium/monster";
import { CRS } from "@/features/compendium/scaling";
import { requireUser } from "@/features/worlds/data";
import { runAi } from "./client";
import { defaultBrief } from "./data";
import { buildMonster, draftSchema, validateMonster, type Check, type Draft } from "./monster-draft";

const SYSTEM = `Design one original monster for the DM's game as words only: name, look, traits and what each move does. The app computes every number (damage dice, attack bonus, hit points, AC, DC) from the challenge rating, so never write those numbers; use {dc} if a trait needs the save DC.
- Make it memorable at the table: one clear tactic the DM can play, one signature move with a strong image, and a look the DM can read aloud in two sentences.
- Fit the DM's world when a brief is given: its tone, the places it could live, the factions that would use or fear it, and its naming style.
- Match the role: brutes hit hard and soak damage, skirmishers move and harass, artillery hurts from range, controllers change the battlefield.
- Give it a weakness or tell that clever players can discover and use.
- Use 2024 Monster Manual wording: conditions and actions as 2024 terms (Bonus Action, the Invisible condition), plain damage resistances, and never the old "from nonmagical attacks" resistance.`;

const input = z.object({
  prompt: z.string().trim().min(3).max(400),
  cr: z.number().refine((n) => CRS.includes(n), "Pick a CR"),
  role: z.enum(["auto", "brute", "skirmisher", "artillery", "controller"]).default("auto"),
  previous: draftSchema.optional(),
  change: z.string().trim().max(300).optional(),
});

export type MonsterDraftResult = { ok: true; draft: Draft; monster: MonsterData; checks: Check[]; cost: number } | { ok: false; error: string };

/** "A swamp hag who steals voices, CR 5" → a balanced stat block to edit and save (F-12.08). */
export async function draftMonster(raw: z.input<typeof input>): Promise<MonsterDraftResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Describe the monster in a few words and pick a CR." };
  const p = parsed.data;
  await requireUser();
  const ask = p.previous && p.change
    ? `Here is the current draft as JSON:\n${JSON.stringify(p.previous)}\n\nChange one thing: ${p.change}\nKeep everything else the same unless the change needs it.`
    : `Monster idea: ${p.prompt}\nChallenge rating: ${p.cr}.${p.role === "auto" ? " Pick the role that fits." : ` Role: ${p.role}.`}`;
  const brief = await defaultBrief().catch(() => "");
  const res = await runAi({ feature: "monster", system: SYSTEM, brief, prompt: ask, schema: draftSchema, effort: "low", maxTokens: 6000 });
  if (!res.ok) return res;
  const draft = p.role === "auto" || (p.previous && p.change) ? res.data : { ...res.data, role: p.role };
  const monster = buildMonster(draft, p.cr);
  return { ok: true, draft, monster, checks: validateMonster(monster, p.cr), cost: res.cost };
}
