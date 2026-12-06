// `pnpm local`: run the DM Tool on this computer with no sign-in, database or hosting to set up.
// Starts the built-in engine (database + files in .dm-tool-data/), builds the app once (and again
// after the code changes), then serves it at http://localhost:3000 and opens the browser.
// Options: --rebuild forces a fresh build; --no-open skips opening the browser.
// Env: PORT (app, default 3000), LOCAL_DB_PORT (engine, default 54399), DM_TOOL_DATA (data folder).
import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = new Set(process.argv.slice(2));
const PORT = process.env.PORT ?? "3000";
const DB_PORT = process.env.LOCAL_DB_PORT ?? "54399";
const APP = `http://localhost:${PORT}`;
const DATA = path.resolve(process.env.DM_TOOL_DATA ?? path.join(ROOT, ".dm-tool-data"));
const env = {
  ...process.env,
  NEXT_PUBLIC_LOCAL_MODE: "1",
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${DB_PORT}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local-publishable-key",
  LOCAL_DB_PORT: DB_PORT,
  DM_TOOL_DATA: DATA,
  LOCAL_APP_ORIGINS: `${APP},http://127.0.0.1:${PORT}`,
  NEXT_TELEMETRY_DISABLED: "1",
};
const children = [];
const stop = () => { for (const c of children) c.kill(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

function run(cmd, cmdArgs, label, readyText) {
  return new Promise((resolve, reject) => {
    const c = spawn(cmd, cmdArgs, { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
    children.push(c);
    const onData = (d) => {
      const text = d.toString();
      process.stdout.write(text.split("\n").filter(Boolean).map((l) => `[${label}] ${l}\n`).join(""));
      if (readyText && text.includes(readyText)) resolve(c);
    };
    c.stdout.on("data", onData);
    c.stderr.on("data", onData);
    c.on("exit", (code) => (readyText ? reject(new Error(`${label} stopped (exit ${code})`)) : code ? reject(new Error(`${label} failed (exit ${code})`)) : resolve(c)));
  });
}

function codeVersion() {
  try { return execSync("git rev-parse HEAD", { cwd: ROOT }).toString().trim() + (execSync("git status --porcelain src", { cwd: ROOT }).toString() ? "+changes" : ""); }
  catch { return "unknown"; }
}

console.log("Starting the DM Tool engine…");
await run(process.execPath, [path.join(ROOT, "scripts/local/engine.mjs")], "engine", "DM Tool engine on");

const stamp = path.join(ROOT, ".next-local", "local-version");
const version = codeVersion();
const built = fs.existsSync(path.join(ROOT, ".next-local", "BUILD_ID")) && fs.existsSync(stamp) && fs.readFileSync(stamp, "utf8") === version;
if (args.has("--rebuild") || !built || version.endsWith("+changes")) {
  console.log("Building the app (first start takes a few minutes)…");
  await run("pnpm", ["exec", "next", "build"], "build");
  fs.writeFileSync(stamp, version);
}

await run("pnpm", ["exec", "next", "start", "-p", PORT, "-H", "127.0.0.1"], "app", "Ready");
console.log(`\nDM Tool is running at ${APP}\nYour data is saved in ${DATA}\nPress Ctrl+C to stop.\n`);
if (!args.has("--no-open")) {
  const [cmd, cmdArgs] = process.platform === "darwin" ? ["open", [APP]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", APP]] : ["xdg-open", [APP]];
  try { spawn(cmd, cmdArgs, { stdio: "ignore", detached: true }).on("error", () => {}).unref(); } catch {}
}
