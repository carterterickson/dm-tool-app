import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/safe-next";
import { isPublicPath } from "@/lib/public-paths";

describe("safeNext", () => {
  it("keeps same-site paths", () =>
    expect(safeNext("/worlds/abc")).toBe("/worlds/abc"));
  it.each([null, "", "https://evil.test", "//evil.test", "/\\evil.test"])(
    "falls back for %s",
    (v) => expect(safeNext(v)).toBe("/worlds"),
  );
});

describe("isPublicPath", () => {
  it.each(["/", "/login", "/auth/callback", "/api/keepalive", "/guide"])(
    "%s is public",
    (p) => expect(isPublicPath(p)).toBe(true),
  );
  it.each(["/worlds", "/loginx", "/authz"])("%s is private", (p) =>
    expect(isPublicPath(p)).toBe(false),
  );
});
