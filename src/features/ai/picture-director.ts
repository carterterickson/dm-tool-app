// The picture director (Carter, Dec 7, review #321): FLUX paints exactly the words it gets and knows
// nothing about the world, so "Lanternrock Lighthouse, the great light on the rock" came back as a
// lighthouse hemmed in by houses, useless to any ship. Claude reads the entry, the places around it
// and the campaign brief first, works out what the thing is for and where it sits, and writes a plain
// visual description for the painter. If Claude isn't available the DM's own words are used, as before.

import { z } from "zod";
import { runAi } from "./client";
import { clip, entryText } from "./brief";
import { briefFor, campaignSources, dmWorld } from "./data";
import { buildPassages, formatPassages, rank } from "./retrieve";
import type { PictureShape } from "./config";
import { briefEntities, DIRECTOR_SYSTEM, directorPrompt, neighbors, playerSafe } from "./picture-director-prompt";
import { requireUser } from "@/features/worlds/data";

const answer = z.object({
  scene: z.string().describe("What to paint: 40-90 words, one paragraph, no names, no style words."),
  mood: z.string().describe("The campaign's mood in 2-6 words, e.g. 'bleak coastal gothic'."),
});

const NO_CAMPAIGN = "00000000-0000-0000-0000-000000000000";

export type Directed = { scene: string; mood: string };

/**
 * A visual description of the DM's request, written by Claude from the world's notes.
 * Null when AI text is unavailable (off, no key, budget used up) or the world isn't the DM's own;
 * the caller then paints the DM's words as they are.
 */
export async function directPicture(p: { request: string; shape: PictureShape; worldId?: string; entityId?: string }): Promise<Directed | null> {
  const world = p.worldId ? await dmWorld(p.worldId) : null;
  // The subject's own campaign, so a campaign-scoped entry is in the sources; else the first live one.
  const { supabase } = await requireUser();
  const { data: row } = p.entityId && world ? await supabase.from("entities").select("parent_id, campaign_id").eq("id", p.entityId).eq("world_id", world.id).maybeSingle() : { data: null };
  const campaignId = world?.campaigns.find((c) => c.id === row?.campaign_id)?.id ?? world?.campaigns[0]?.id;
  let brief = "";
  let entry = "";
  let related = "";
  if (world) {
    // A world with no live campaign still has world-wide lore: the nil id keeps those entries and no sessions.
    const sources = await campaignSources(world.id, campaignId ?? NO_CAMPAIGN);
    // The brief is built only from what players can see, with DM-only parts stripped (Codex review on #347).
    if (campaignId) brief = await briefFor(world, campaignId, { entities: briefEntities(sources.entities), sessions: [] }, "lite");
    const names = new Map(sources.entities.map((e) => [e.id, e.name]));
    const found = p.entityId ? sources.entities.find((e) => e.id === p.entityId) : undefined;
    if (found) {
      entry = entryText(playerSafe(found), names).slice(0, 3000);
      const close = neighbors(sources.entities, found, row?.parent_id ?? null);
      const skip = new Set([found.id, ...close.map((e) => e.id)]);
      const near = rank(buildPassages(sources, "player"), `${found.name} ${found.summary} ${found.md.slice(0, 400)}`, 4_000, 5).filter((x) => !skip.has(x.id));
      related = [
        ...close.map((e, i) => `<place_or_link ref="N${i + 1}">\n${clip(entryText(playerSafe(e), names), 700)}\n</place_or_link>`),
        near.length ? formatPassages(near) : "",
      ].filter(Boolean).join("\n");
    }
  }
  const res = await runAi({
    feature: "picture",
    campaignId: campaignId ?? null,
    system: DIRECTOR_SYSTEM,
    brief: brief || undefined,
    prompt: directorPrompt({ request: p.request, shape: p.shape, entry, related }),
    schema: answer,
    effort: "low",
    maxTokens: 2000,
  });
  if (!res.ok) return null;
  const scene = res.data.scene.replace(/\s+/g, " ").trim();
  if (scene.length < 20) return null;
  return { scene: scene.slice(0, 800), mood: res.data.mood.replace(/\s+/g, " ").trim().slice(0, 80) };
}
