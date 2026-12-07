// Writes the balance check's yardstick: one line of numbers per SRD 5.2.1 monster (CC-BY-4.0),
// from 5e-bits/5e-database at the commit supabase/seed/srd_2024.sql pins. See vitest.srd-balance.config.ts.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "vitest";
import { monsterStats } from "../src/features/compendium/balance";
import type { MonsterData } from "../src/features/compendium/monster";

test("write srd-monster-stats.json", () => {
  const file = process.env.SRD_MONSTERS;
  if (!file) throw new Error("Set SRD_MONSTERS to 5e-database/src/2024/en/5e-SRD-Monsters.json");
  const raw = JSON.parse(readFileSync(file, "utf8")) as (MonsterData & { index: string })[];
  const rows = raw
    .filter((m) => typeof m.challenge_rating === "number")
    .map((m) => ({ id: m.index, name: m.name, cr: m.challenge_rating!, type: m.type ?? "", ...monsterStats(m) }));
  const out = path.resolve(__dirname, "../src/features/compendium/srd-monster-stats.json");
  writeFileSync(out, "[\n" + rows.map((r) => JSON.stringify(r)).join(",\n") + "\n]\n");
  console.log(`wrote ${rows.length} monsters`);
});
