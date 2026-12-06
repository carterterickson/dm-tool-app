"use server";

import type { ZeroSuggestResult } from "@/features/ai/zero-suggest";

/** Preview only: canned AI help so the session zero flow can be tested without a key. */
export async function fakeZeroSuggest(req: { kind: string }): Promise<ZeroSuggestResult> {
  if (process.env.VERCEL_ENV === "production") return { ok: false, error: "Preview only." };
  const options: Record<string, { title: string; text: string }[]> = {
    genre: [
      { title: "", text: "A drowning port where every debt comes due, and the PCs decide who pays." },
      { title: "", text: "Smugglers and saints fight over a harbor the sea is taking back." },
      { title: "", text: "Small people make hard choices while old powers wake under the water." },
    ],
    name: [
      { title: "Low Tide", text: "The sea is taking the city back, a little each day." },
      { title: "Salt and Ash", text: "What's left after the fire and the flood." },
      { title: "The Lantern Coast", text: "Every light on this shore is bought or stolen." },
    ],
    features: [
      { title: "", text: "The tide never fully goes out" },
      { title: "", text: "Salt is money, and money rusts" },
      { title: "", text: "Bells ring on their own before a storm" },
    ],
    conflicts: [
      { title: "", text: "The Tide Guild wants the old lighthouse the council just sold" },
      { title: "", text: "Smugglers need the fog the lamplighters are paid to burn off" },
      { title: "", text: "The rising tide is drowning the poor quarter first" },
    ],
    faction: [
      { title: "The Lamplighters", text: "They keep the harbor lit and sell what they see at night." },
      { title: "The Drowned Choir", text: "They pray the sea takes the city." },
      { title: "Saltwrights", text: "They own every pan of salt on the coast." },
    ],
    npc: [
      { title: "Mother Brine", text: "Runs the fish market\nOwes the Tide Guild\nKnows every boat by its creak" },
      { title: "Teo Varrick", text: "Young lamplighter\nSees too much at night" },
      { title: "Captain Sel", text: "Retired smuggler\nWants one last run" },
    ],
    location: [
      { title: "The Sunken Steps", text: "A market on stairs the tide climbs a little higher each year." },
      { title: "Bellwater Chapel", text: "The Drowned Choir sings here at low tide." },
      { title: "The Salt Pans", text: "Flat white fields the Saltwrights guard with dogs." },
    ],
  };
  return { ok: true, options: options[req.kind] ?? [] };
}
