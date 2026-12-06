// Builds the app for the desktop download and gathers everything it needs into desktop/app/:
//   server/  the self-contained Next server (standalone output, static files and public/)
//   engine/  the built-in database (scripts/local/engine.mjs + PGlite)
//   supabase/ the schema, migrations and SRD loader the engine runs on first start
// Then `npm --prefix desktop run dist` wraps it in Electron. Run from the repo root on the
// operating system you are building for (Next's server picks up platform files).
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "desktop", "app");
const DIST = path.join(ROOT, ".next-local");
// Must match desktop/main.cjs: the browser code has the engine address built in.
const DB_PORT = "54399";
const env = {
  ...process.env,
  NEXT_PUBLIC_LOCAL_MODE: "1",
  DM_TOOL_DESKTOP: "1",
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${DB_PORT}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local-publishable-key",
  NEXT_TELEMETRY_DISABLED: "1",
};
const copy = (from, to) => fs.cpSync(from, to, { recursive: true, dereference: true });

if (!process.argv.includes("--skip-build")) {
  execSync("node scripts/copy-ocr-assets.mjs", { cwd: ROOT, stdio: "inherit", env });
  execSync("pnpm exec next build", { cwd: ROOT, stdio: "inherit", env });
}
const standalone = path.join(DIST, "standalone");
if (!fs.existsSync(path.join(standalone, "server.js"))) throw new Error("No standalone server: was the build run with DM_TOOL_DESKTOP=1?");

fs.rmSync(OUT, { recursive: true, force: true });
copy(standalone, path.join(OUT, "server"));
copy(path.join(DIST, "static"), path.join(OUT, "server", ".next-local", "static"));
copy(path.join(ROOT, "public"), path.join(OUT, "server", "public"));
// The sample world reads its pictures from disk.
copy(path.join(ROOT, "src", "features", "sample", "art"), path.join(OUT, "server", "src", "features", "sample", "art"));
// Build caches the server never reads.
fs.rmSync(path.join(OUT, "server", ".next-local", "cache"), { recursive: true, force: true });

fs.mkdirSync(path.join(OUT, "engine"), { recursive: true });
fs.copyFileSync(path.join(ROOT, "scripts", "local", "engine.mjs"), path.join(OUT, "engine", "engine.mjs"));
copy(path.join(ROOT, "node_modules", "@electric-sql", "pglite"), path.join(OUT, "engine", "node_modules", "@electric-sql", "pglite"));

for (const p of ["supabase/local/bootstrap.sql", "supabase/migrations", "supabase/seed/srd_2024.sql"]) copy(path.join(ROOT, p), path.join(OUT, p));

// A Mac app bundle can't be signed with symlinks pointing around inside it, and Windows can't
// always make them. Build with a flat node_modules: pnpm install --config.node-linker=hoisted.
const links = [];
const findLinks = (p) => {
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const full = path.join(p, e.name);
    if (e.isSymbolicLink()) links.push(path.relative(OUT, full));
    else if (e.isDirectory()) findLinks(full);
  }
};
findLinks(OUT);
if (links.length) throw new Error(`Symlinks left in desktop/app (install with --config.node-linker=hoisted): ${links.slice(0, 5).join(", ")}`);

const version = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
fs.writeFileSync(path.join(OUT, "build.json"), JSON.stringify({ version, dbPort: DB_PORT, builtAt: new Date().toISOString() }, null, 2));
const bytes = (p) => (fs.statSync(p).isDirectory() ? fs.readdirSync(p).reduce((n, f) => n + bytes(path.join(p, f)), 0) : fs.statSync(p).size);
console.log(`Desktop app files ready in desktop/app (${Math.round(bytes(OUT) / 1e6)} MB).`);
