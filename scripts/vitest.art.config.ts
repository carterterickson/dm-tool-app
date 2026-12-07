import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Runs only the book art benchmark (needs the DM's book PDFs on this machine).
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["scripts/book-art-accuracy.test.ts"],
    testTimeout: 0,
  },
});
