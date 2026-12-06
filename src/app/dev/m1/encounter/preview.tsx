"use client";

import { monsterInfo } from "@/features/encounters/encounter";
import { EncounterBuilder } from "@/features/encounters/encounter-builder";
import { encounters, monsters, party } from "../encounter-sample";
import { C, ruleEntries, W } from "../sample";

const entries = Object.values(ruleEntries);

/** The builder with in-memory stand-ins for search and save. */
export function EncounterPreview() {
  return (
    <EncounterBuilder
      worldId={W}
      campaignId={C}
      encounter={encounters[0]}
      monsters={monsters}
      party={party}
      preview
      runHref="#"
      actions={{
        saveFoes: async () => {},
        findMonsters: async ({ q, crMin, crMax }) =>
          entries
            .map((r) => monsterInfo(r.id, r.name, r.data))
            .filter((m) => (!q || m.name.toLowerCase().includes(q.toLowerCase())) && (crMin == null || (m.cr ?? 0) >= crMin) && (crMax == null || (m.cr ?? 0) <= crMax))
            .map((m) => ({ id: m.id, name: m.name, cr: m.cr, type: m.type, source: "System Reference Document 5.2.1" })),
        monsterById: async (id) => {
          const r = entries.find((e) => e.id === id);
          return r ? monsterInfo(r.id, r.name, r.data) : null;
        },
      }}
    />
  );
}
