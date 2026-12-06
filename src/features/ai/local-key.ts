import "server-only";
import fs from "node:fs";
import path from "node:path";
import { LOCAL_MODE } from "@/lib/local-mode";

// Local app only: the DM pastes their own Anthropic key in Settings. It is saved in the data
// folder on their computer (owner-only file), read on the server, and never sent to the browser.
// The hosted app ignores this and uses the ANTHROPIC_API_KEY environment variable.

function keyFile() {
  const dir = process.env.DM_TOOL_DATA ?? path.join(process.cwd(), ".dm-tool-data");
  return path.join(dir, "ai-key.json");
}

export function readLocalKey(): string | null {
  if (!LOCAL_MODE) return null;
  try {
    const v = JSON.parse(fs.readFileSync(keyFile(), "utf8")) as { key?: unknown };
    return typeof v.key === "string" && v.key.trim() ? v.key.trim() : null;
  } catch {
    return null;
  }
}

export function writeLocalKey(key: string | null) {
  if (!LOCAL_MODE) throw new Error("Only the local app stores a key.");
  const f = keyFile();
  if (!key) {
    fs.rmSync(f, { force: true });
    return;
  }
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify({ key }), { mode: 0o600 });
  // `mode` only applies when the file is created; tighten an existing one (e.g. a restored backup) too.
  fs.chmodSync(f, 0o600);
}

/** The key the app calls the model with: the server's own, else the local one. */
export function apiKey(): string | undefined {
  return process.env.ANTHROPIC_API_KEY?.trim() || readLocalKey() || undefined;
}

/** "…AbCd": enough to recognise a saved key without showing it. */
export function keyHint(key: string | null): string | null {
  return key ? `…${key.slice(-4)}` : null;
}

/** Anthropic API keys start with sk-ant-. Catches pasting the wrong thing. */
export function looksLikeKey(key: string): boolean {
  return /^sk-ant-[A-Za-z0-9_-]{20,}$/.test(key.trim());
}
