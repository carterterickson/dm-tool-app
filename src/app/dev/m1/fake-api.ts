"use client";

import type { CockpitApi, EventRow } from "@/features/cockpit/api";
import { ruleEntries } from "./sample";

let n = 0;
const ev = (kind: string, text: string, entity_id?: string): EventRow => ({
  id: `ev${n++}`,
  kind,
  text,
  entity_id: entity_id ?? null,
  created_at: new Date().toISOString(),
});

/** In-memory stand-ins for the server actions, for the /dev preview only. */
export const fakeApi: CockpitApi = {
  savePrep: async () => ({}),
  setPrepMeta: async (_id, meta) => meta,
  saveCombat: async (i) => i.combatId ?? "preview-combat",
  logEvent: async (i) => ev(i.kind, i.text, i.entityId),
  revealSecret: async (i) => ev("reveal", `${i.partial ? "Hinted" : "Revealed"} to ${i.text ?? i.to}`, i.secretId),
  markClueFound: async (i) => ev("clue", "Clue found", i.clueId),
  touchThread: async (i) => ev("thread", "Thread came up", i.threadId),
  searchRules: async (q) =>
    Object.values(ruleEntries)
      .filter((r) => r.name.toLowerCase().includes(q.toLowerCase()))
      .map((r) => ({ id: r.id, kind: r.kind, name: r.name, summary: "SRD creature", cr: null, source_key: "srd-5.2.1" })),
  getRule: async (id) => ruleEntries[id] ?? null,
  quickConsequence: async (i) => ({ consequence: { id: "c1", name: i.text }, event: ev("note", `Consequence: ${i.text}`) }),
  createStub: async (i) => ({ id: `00000000-0000-4000-8000-${String(Date.now()).slice(-12)}`, name: i.name, type: i.type }),
  setAttitude: async (i) => i.attitude,
};
