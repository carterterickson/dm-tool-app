import "server-only";
import { z } from "zod";
import { runAi } from "@/features/ai/client";
import { requireUser } from "@/features/worlds/data";
import type { Answers, ModelKind } from "./catalog";
import { lookSentences, requestText } from "./known-looks";
import { identityText, lookSentencesFor } from "./tripo-prompt";

// Carter, Dec 11 (on #553): whatever is asked for, the words sent to a picture or 3D generator
// must already carry what everyone knows about it: a tiefling's red skin, horns and tail, a
// beholder's floating eye, a dwarven hall's carved stone, a lich's phylactery. The fixed list in
// known-looks.ts covers common species and monsters for free; this asks Claude once per wording so
// ANY race, creature, place or object gets its usual look. Saved per world (ai_options), so a
// request asks once, not on every page view. Without AI, the fixed list is used.

const answer = z.object({
  looks: z.array(z.object({ name: z.string(), look: z.string() })).max(5),
});

export const LOOKS_SYSTEM = `You help an image generator that doesn't know fantasy. Read a request for a picture or 3D model.

List each fantasy race, species, creature, monster, kind of place, building or object that the request names or clearly is (from D&D and wider fantasy), and the visible traits most fans would expect it to have: colours, body parts, materials, shapes, signature features. Examples: a tiefling has red skin, two large curved horns and a long thin tail; a beholder is a floating round body with one huge central eye and ten eye-stalks; a dwarven forge hall is carved from living stone with deep rune-cut pillars and glowing forges; a lich's phylactery is a small sealed box or amulet etched with dark runes.

Rules:
- Only traits a viewer can see. Short phrases, at most 30 words for each thing.
- Leave out a trait when the request already says something about that part (its own skin colour, "no tail", its own hair). The request's words always win.
- Skip ordinary real-world things (a human, a horse, an oak, a sword, a house) unless they are a fantasy kind of that thing.
- At most 4 things, most important first. An empty list when nothing needs it.`;

const memo = new Map<string, Promise<string[]>>();
const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};

/** Sentences like "Tiefling look: red skin, …" for this request. Never throws. */
export async function loreLooksFor(worldId: string, kind: ModelKind, a: Answers): Promise<string[]> {
  const text = requestText(kind, a);
  const fallback = lookSentencesFor(kind, a);
  if (!identityText(kind, a).trim() && !a.oneline?.trim()) return fallback;
  const key = `${worldId}:${hash(text)}`;
  let p = memo.get(key);
  if (!p) {
    p = ask(worldId, text).then((got) => got ?? fallback);
    memo.set(key, p);
    if (memo.size > 300) memo.delete(memo.keys().next().value!);
  }
  return p.catch(() => fallback);
}

async function ask(worldId: string, text: string): Promise<string[] | null> {
  const spot = `looks:${hash(text)}`;
  const { supabase } = await requireUser();
  const saved = await supabase.from("ai_options").select("text").eq("world_id", worldId).eq("spot", spot).limit(1).maybeSingle();
  if (saved.data?.text) {
    try {
      const list = JSON.parse(saved.data.text);
      if (Array.isArray(list) && list.every((x) => typeof x === "string")) return list;
    } catch {
      /* ask again */
    }
  }
  const res = await runAi({ feature: "picture", system: LOOKS_SYSTEM, prompt: `<request>\n${text}\n</request>`, schema: answer, effort: "low", maxTokens: 800 }).catch(() => null);
  if (!res?.ok) return null;
  const list = lookSentences(res.data.looks);
  await supabase.from("ai_options").insert({ world_id: worldId, spot, text: JSON.stringify(list) }).then(
    () => undefined,
    () => undefined,
  );
  return list;
}

