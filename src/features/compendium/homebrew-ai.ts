"use server";

import { z } from "zod";
import { runAi } from "@/features/ai/client";

const SYSTEM = `You help a tabletop DM make their own homebrew monsters, spells and magic items for D&D 5e (2024 rules).
Give three clearly different, original options for the one field asked for. Keep each one usable as written:
names are 1-4 words; effects and abilities are short, balanced for the entry's level or rarity, and use 2024 wording
("Melee Attack Roll: +5, reach 5 ft. Hit: 8 (1d10 + 3) Piercing damage."). Never copy text from published books.`;

const FIELDS = {
  name: "a name",
  effect: "what it does (the rules text), one short paragraph",
  traits: "one trait in the form 'Name. What it does.'",
  actions: "one action in the form 'Name. What it does.' with attack and damage numbers",
} as const;

const input = z.object({
  kind: z.enum(["creature", "spell", "magic_item"]),
  field: z.enum(["name", "effect", "traits", "actions"]),
  draft: z.record(z.string(), z.unknown()),
  hint: z.string().trim().max(300).default(""),
});

const out = z.object({ options: z.array(z.string()) });

/** Three AI ideas for one field of a homebrew entry, using what's filled in so far. */
export async function homebrewIdeas(raw: z.input<typeof input>): Promise<{ ok: true; options: string[] } | { ok: false; error: string }> {
  const p = input.safeParse(raw);
  if (!p.success) return { ok: false, error: "Couldn't read the form." };
  const { kind, field, draft, hint } = p.data;
  const noun = kind === "creature" ? "monster" : kind === "spell" ? "spell" : "magic item or weapon";
  const so_far = JSON.stringify(draft, (k, v) => (k === "image" ? undefined : v)).slice(0, 4000);
  const prompt = `Homebrew ${noun} so far (JSON): ${so_far}\n\nGive 3 options for ${FIELDS[field]}.${hint ? ` The DM says: "${hint}"` : ""}`;
  const res = await runAi({ feature: "monster", system: SYSTEM, prompt, schema: out, effort: "low", maxTokens: 1500 });
  if (!res.ok) return res;
  return { ok: true, options: res.data.options.map((o) => o.trim()).filter(Boolean).slice(0, 3) };
}
