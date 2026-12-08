// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("sealing the Tripo sign-in", () => {
  beforeAll(() => {
    process.env.TRIPO_SECRET = "a-test-secret-that-is-long-enough";
  });

  it("round-trips and hides the token", async () => {
    const { seal, unseal } = await import("@/features/models3d/tripo/seal");
    const s = seal({ access_token: "tok-123", expires_at: 5 });
    expect(s).not.toContain("tok-123");
    expect(unseal(s)).toEqual({ access_token: "tok-123", expires_at: 5 });
  });

  it("refuses a tampered or foreign value", async () => {
    const { seal, unseal } = await import("@/features/models3d/tripo/seal");
    const s = seal({ a: 1 });
    const parts = s.split(".");
    parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("A") ? "BB" : "AA");
    expect(unseal(parts.join("."))).toBeNull();
    expect(unseal("garbage")).toBeNull();
  });

  it("only allows paths inside the app after sign-in", async () => {
    const { safeNext } = await import("@/features/models3d/tripo/config");
    expect(safeNext("/w/abc/assets/models")).toBe("/w/abc/assets/models");
    expect(safeNext("//evil.example")).toBe("/worlds");
    expect(safeNext("https://evil.example")).toBe("/worlds");
    expect(safeNext(null)).toBe("/worlds");
  });
});
