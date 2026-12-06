import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-local/**",
    ".dm-tool-data/**",
    "desktop/node_modules/**",
    "desktop/app/**",
    "desktop/dist/**",
    // Electron's main process is plain CommonJS.
    "desktop/main.cjs",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Copied OCR engine files (scripts/copy-ocr-assets.mjs).
    "public/ocr/**",
    // Third-party design skill (github.com/pbakaus/impeccable).
    ".claude/**",
  ]),
]);

export default eslintConfig;
