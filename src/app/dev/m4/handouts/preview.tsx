"use client";

import { HandoutStudio, type HandoutsApi } from "@/features/handouts/handout-studio";

const api: HandoutsApi = { save: async (h) => h.id ?? crypto.randomUUID(), remove: async () => {}, reveal: async () => {} };

export function HandoutsPreview() {
  return (
    <HandoutStudio
      api={api}
      sessionId="00000000-0000-4000-8000-000000000003"
      initial={[
        { id: "h1", title: "Wanted: Captain Marrow", style: "wanted", body: "For arson, smuggling and the drowning of the Tide Guild's ledger clerk.\n\nReward: 200 gold crowns, alive.", assetId: "i1", clueId: "c1", revealedAt: null },
        { id: "h2", title: "A letter sealed in black wax", style: "letter", body: "Ysolde —\n\nThe ledger burns tonight with the mill. Keep the harbor watch busy until the second bell.\n\n— M.", assetId: null, clueId: null, revealedAt: "2026-12-01T20:00:00Z" },
        { id: "h3", title: "Fire at the Old Mill", style: "newspaper", body: "Flames lit the harbor sky last night as the Old Mill burned to its stones. Witnesses report goblins fleeing toward the marsh.\n\nThe Tide Guild denies any involvement.", assetId: null, clueId: null, revealedAt: null },
      ]}
      images={[{ id: "i1", name: "Brann Kettle", src: "/dev/portrait-brann.svg" }]}
      clues={[{ id: "c1", name: "Marrow is alive", type: "clue" }]}
    />
  );
}
