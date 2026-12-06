"use server";

import { z } from "zod";
import type { MonsterData } from "@/features/compendium/monster";
import { CRS } from "@/features/compendium/scaling";
import { requireUser } from "@/features/worlds/data";
import { runAi } from "./client";
import { buildMonster, draftSchema, validateMonster, type Check, type Draft } from "./monster-draft";

const SYSTEM = `You design original monsters for a tabletop DM's homebrew game (5e-style stat blocks).
Write only words: the name, look, traits and what each move does. Never write damage dice, attack bonuses, hit points, AC or DC numbers; the app computes them from the challenge rating. Use {dc} if a trait needs the save DC.
Make the monster memorable at the table: one clear tactic, one signature move, flavor the DM can read aloud.
Invent it; never copy a published monster's name or text.`;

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
  const res = await runAi({ feature: "monster", system: SYSTEM, prompt: ask, schema: draftSchema, effort: "low", maxTokens: 6000 });
  if (!res.ok) return res;
  const draft = p.role === "auto" || (p.previous && p.change) ? res.data : { ...res.data, role: p.role };
  const monster = buildMonster(draft, p.cr);
  return { ok: true, draft, monster, checks: validateMonster(monster, p.cr), cost: res.cost };
}
