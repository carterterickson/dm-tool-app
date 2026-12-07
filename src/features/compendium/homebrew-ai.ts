"use server";

import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { defaultBrief } from "@/features/ai/data";

const SYSTEM = `Help the DM make their own homebrew monster, spell or magic item, one field at a time. Give three clearly different, original options for the one field asked for.
- Fit the entry as filled in so far: its level or CR, rarity, school, type and theme. Never contradict a field already filled.
- Fit the DM's world when a brief is given: its tone, naming style and the people, places and factions that would make or use this.
- Names are 1 to 4 words. Rules text uses 2024 wording and is balanced for the entry's level, CR or rarity; numbers follow the 2024 guidelines (for example "Melee Attack Roll: +5, reach 5 ft. Hit: 8 (1d10 + 3) Piercing damage.").
- Each option is ready to paste into the field as written, with one memorable hook a player would talk about after the session.`;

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
  const prompt = `<homebrew_${kind}_so_far>\n${so_far}\n</homebrew_${kind}_so_far>\n\nGive 3 options for ${FIELDS[field]} of this ${noun}.${hint ? `\nThe DM's own words: "${hint}". Honor them first.` : ""}`;
  const brief = await defaultBrief().catch(() => "");
  const res = await runAi({ feature: "monster", system: SYSTEM, brief, prompt, schema: out, effort: "low", maxTokens: 1500 });
  if (!res.ok) return res;
  return { ok: true, options: res.data.options.map((o) => o.trim()).filter(Boolean).slice(0, 3) };
}
