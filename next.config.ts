import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // `pnpm local` builds into its own folder so it never clashes with `pnpm dev` or a Vercel build.
  ...(process.env.NEXT_PUBLIC_LOCAL_MODE === "1" ? { distDir: ".next-local" } : {}),
  // The desktop app ships a self-contained server (scripts/desktop/assemble.mjs).
  ...(process.env.DM_TOOL_DESKTOP === "1" ? { output: "standalone" as const } : {}),
  // The build an open tab is running, compared with /api/version to offer a reload after a deploy.
  env: { NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
  // The sample world's pictures are read from disk when it loads.
  outputFileTracingIncludes: {
    "/api/sample-world": ["./src/features/sample/art/**/*"],
  },
  partialPrefetching: true,
  experimental: { staleTimes: { dynamic: 120 } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
