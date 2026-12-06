"use client";

import { NewEntry } from "@/features/lore/new-entry";
import { sceneDraft } from "@/features/scenes/scene-ideas";
import { C, index, W } from "../sample";

const fake = [
  {
    name: "Ashes at the Eel",
    summary: "Ysolde Varn hires the party to find who burned the tavern.",
    kind: "social",
    goal: "Learn who set the fire",
    cast: ["Ysolde Varn", "Brann Kettle"],
    read_aloud: "Smoke still curls from the black ribs of The Drowned Eel.",
    dialogue: ["Ysolde Varn: Find the arsonist and name your price.", "If they press her: She glances at the guild hall."],
    outcomes: ["They suspect Ysolde", "Brann points them to the mill"],
  },
  {
    name: "Goblins in the mill",
    summary: "Scavengers pick through the burned mill at low tide.",
    kind: "combat",
    goal: "Drive them off or bargain",
    cast: [],
    read_aloud: "Something small clatters in the ash.",
    dialogue: [],
    outcomes: ["They find the guild ledger"],
  },
  {
    name: "Guild thugs",
    summary: "Tide Guild enforcers lean on Brann Kettle.",
    kind: "social",
    goal: "Protect Brann",
    cast: ["Brann Kettle"],
    read_aloud: "Three heavies block the alley.",
    dialogue: [],
    outcomes: ["Brann owes them"],
  },
];

export function NewScenePreview() {
  return (
    <NewEntry
      ai={{ ready: true }}
      ask={async () => ({ ok: true, ideas: fake.map((i) => sceneDraft(i, index)), cost: 0 })}
      worldId={W}
      defaultType="scene"
      defaultCampaignId={C}
      campaigns={[{ id: C, name: "Salt and Ash" }]}
      index={index}
      cancelHref="/dev/m1/cockpit"
    />
  );
}
