import { defineConfig } from "vitest/config";

// Runs only the import accuracy benchmark (needs book PDFs on this machine).
export default defineConfig({
  test: {
    environment: "node",
    include: ["scripts/import-accuracy.test.ts"],
    testTimeout: 0,
  },
});
