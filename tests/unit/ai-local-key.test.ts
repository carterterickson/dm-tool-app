import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dmtool-key-"));

async function load(local: boolean) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_LOCAL_MODE", local ? "1" : "");
  vi.stubEnv("DM_TOOL_DATA", dir);
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  return import("@/features/ai/local-key");
}

describe("local AI key", () => {
  beforeEach(() => fs.rmSync(path.join(dir, "ai-key.json"), { force: true }));
  afterEach(() => vi.unstubAllEnvs());

  it("saves the key on this computer, owner-only, and uses it", async () => {
    const k = await load(true);
    const key = "sk-ant-api03-" + "x".repeat(40) + "AbCd";
    k.writeLocalKey(key);
    const file = path.join(dir, "ai-key.json");
    expect(fs.statSync(file).mode & 0o077).toBe(0);
    expect(k.readLocalKey()).toBe(key);
    expect(k.apiKey()).toBe(key);
    expect(k.keyHint(key)).toBe("…AbCd");
    k.writeLocalKey(null);
    expect(k.apiKey()).toBeUndefined();
  });

  it("tightens an existing key file that others could read", async () => {
    const k = await load(true);
    const file = path.join(dir, "ai-key.json");
    fs.writeFileSync(file, "{}", { mode: 0o644 });
    fs.chmodSync(file, 0o644);
    k.writeLocalKey("sk-ant-api03-" + "w".repeat(40));
    expect(fs.statSync(file).mode & 0o077).toBe(0);
  });

  it("prefers the server's own key", async () => {
    const k = await load(true);
    k.writeLocalKey("sk-ant-api03-" + "y".repeat(40));
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-server");
    expect(k.apiKey()).toBe("sk-ant-server");
  });

  it("is ignored outside the local app", async () => {
    fs.writeFileSync(path.join(dir, "ai-key.json"), JSON.stringify({ key: "sk-ant-api03-" + "z".repeat(40) }));
    const k = await load(false);
    expect(k.readLocalKey()).toBeNull();
    expect(() => k.writeLocalKey("x")).toThrow();
  });

  it("spots something that isn't an Anthropic key", async () => {
    const k = await load(true);
    expect(k.looksLikeKey("sk-ant-api03-" + "a".repeat(30))).toBe(true);
    expect(k.looksLikeKey("sk-proj-abc")).toBe(false);
    expect(k.looksLikeKey("")).toBe(false);
  });
});
