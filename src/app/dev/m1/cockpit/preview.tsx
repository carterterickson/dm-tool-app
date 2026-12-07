"use client";

import { Cockpit } from "@/features/cockpit/cockpit";
import type { CockpitExtras } from "@/features/cockpit/extras";
import { readPrep } from "@/features/sessions/prep";
import { encounters, monsters } from "../encounter-sample";
import { fakeApi } from "../fake-api";
import { fakeBlockApi, sampleRun } from "./blocks-sample";
import { C, id, index, prepText, S, sampleCombat, story, W } from "../sample";

const now = Date.parse("2026-12-05T20:23:00Z");

const extras: CockpitExtras = {
  houseRules: [
    { id: id(300), name: "Potions are a bonus action", type: "house_rule", summary: "Drinking your own potion; feeding one to an ally is an action", status: "", tags: [], fields: { quick: "yes" } },
    { id: id(301), name: "Flanking gives +2", type: "house_rule", summary: "Not advantage", status: "", tags: [], fields: { quick: "yes" } },
  ],
  tables: [
    { id: id(310), name: "Marsh encounters", fields: { die: "d6", rows: "1-2 | 1d4 giant leeches\n3-4 | Smugglers' skiff with 2d6 × 10 gp of contraband\n5 | Will-o'-wisp\n6 | Captain Marrow's lookout" } },
    { id: id(311), name: "Tavern rumors", fields: { rows: "The mill fire was no accident\nThe harbormaster pays in old coin\nSomething sings under the bay" } },
  ],
  randomTables: [
    { id: id(330), name: "Dockside encounters", rows: "{{table:Dock names}}, a net-mender, wants news\nA gull steals something shiny" },
    { id: id(331), name: "Dock names", rows: "Maren\nTobin", helper: true },
  ],
  roleplay: {
    [id(10)]: {
      pronounce: "ee-SOLD VARN",
      role: "Harbormaster",
      want: "Keep the guild's ledger hidden",
      voice: "Clipped, never sits down",
      like: "A tired customs officer",
      says: ["Papers first, then excuses.", "The guild pays its debts. Eventually.", "Fire? What fire?"],
      pressure: "Bargains, then calls the watch",
      attitude: "wary",
      secret: "Set the fire to hide the ledger",
      knows: [{ id: id(70), name: "Ysolde set the fire to hide the guild's ledger" }],
    },
  },
  sounds: [{ id: id(320), name: "Battle drums", fields: { mood: "combat", url: "https://example.com/drums.mp3" } }],
};

// ?party=7 previews a full table: four more PCs.
const morePcs = ["Oskar", "Wren", "Brigid", "Teodor"].map((name, i) => ({
  id: id(60 + i), name, type: "pc", status: "active", summary: "Level 3", fields: { ac: String(12 + i), passive: String(10 + i), hp_max: "24" },
}));

export function CockpitPreview({ empty, extra, scenes, bigParty, status = "live", withBlocks, look }: { empty?: boolean; extra?: React.ReactNode; scenes?: import("@/features/scenes/scene").SceneRow[]; bigParty?: boolean; status?: string; withBlocks?: boolean; look?: import("@/features/cockpit/block-run").BlockLook }) {
  return (
    <Cockpit
      api={withBlocks ? { ...fakeApi, blocks: fakeBlockApi } : fakeApi}
      run={withBlocks ? sampleRun : undefined}
      blockLook={look}
      worldId={W}
      campaignId={C}
      session={{ id: S, number: 5, title: "Smoke over the mill", status, started_at: status === "live" ? new Date(now - 83 * 60000).toISOString() : null, in_world_date: "3rd of Frostfall" }}
      prep={{ ...readPrep(prepText), clock: 2 * 1440 + 15 * 60 + 40 }}
      index={index}
      story={bigParty ? [...story, ...morePcs] : story}
      events={[
        { id: "e1", kind: "note", text: `Party agreed to work for @[Ysolde Varn](${id(10)}).`, entity_id: id(10), created_at: new Date(now - 50 * 60000).toISOString() },
        { id: "e2", kind: "moment", text: "Rook carried Brann out of the fire. Table cheered.", entity_id: null, created_at: new Date(now - 30 * 60000).toISOString() },
        { id: "e3", kind: "reveal", text: "Hinted to the party", entity_id: id(71), created_at: new Date(now - 10 * 60000).toISOString() },
      ]}
      combat={empty ? null : { id: "c1", state: sampleCombat() }}
      partyLevel={3}
      encounters={{ list: encounters.filter((e) => e.groups.length), monsters }}
      extras={extras}
      preview
      storyTools={extra}
      scenes={scenes}
    />
  );
}
