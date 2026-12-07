import path from "node:path";
import { defineConfig } from "vitest/config";

// Rebuilds src/features/compendium/srd-monster-stats.json (the balance check's yardstick).
// SRD_MONSTERS=/path/to/5e-database/src/2024/en/5e-SRD-Monsters.json pnpm srd-balance
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "../src") } },
  test: { environment: "node", include: ["scripts/srd-balance.gen.ts"] },
});
