import { describe, expect, it } from "vitest";
import { authCookieName, encodeSessionCookie } from "@/lib/local-mode";

describe("local mode session cookie", () => {
  it("uses the cookie name @supabase/ssr reads for the engine's address", () => {
    expect(authCookieName("http://127.0.0.1:54399")).toBe("sb-127-auth-token");
    expect(authCookieName("https://abc.supabase.co")).toBe("sb-abc-auth-token");
  });

  it("encodes the session as base64url JSON, including non-ASCII text", () => {
    const session = { access_token: "a.b.c", user: { email: "dm@local.dmtool", name: "Brïnehold’s DM" } };
    const value = encodeSessionCookie(session);
    expect(value.startsWith("base64-")).toBe(true);
    const raw = value.slice(7);
    expect(raw).not.toMatch(/[+/=]/);
    const json = Buffer.from(raw, "base64url").toString("utf8");
    expect(JSON.parse(json)).toEqual(session);
  });
});
