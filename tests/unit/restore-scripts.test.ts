// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { CALM_KEY, CALM_RESTORE, RAIL_KEY, RAIL_RESTORE } from "@/features/shell/restore-scripts";

describe("pre-paint restore scripts", () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.calm;
    delete document.documentElement.dataset.rail;
  });

  it("restores calm mode and the collapsed rail from this device", () => {
    localStorage.setItem(CALM_KEY, "1");
    localStorage.setItem(RAIL_KEY, "icons");
    new Function(CALM_RESTORE + RAIL_RESTORE)();
    expect(document.documentElement.dataset.calm).toBe("1");
    expect(document.documentElement.dataset.rail).toBe("icons");
  });

  it("leaves both off when nothing is saved", () => {
    new Function(CALM_RESTORE + RAIL_RESTORE)();
    expect(document.documentElement.dataset.calm).toBeUndefined();
    expect(document.documentElement.dataset.rail).toBeUndefined();
  });

  it("is not exported from a client file, where the server would get a stub instead of the string", () => {
    const src = readFileSync("src/features/shell/restore-scripts.ts", "utf8");
    expect(src).not.toMatch(/^["']use client["']/m);
    const shell = readFileSync("src/features/shell/shell-frame.tsx", "utf8");
    expect(shell).toMatch(/from "\.\/restore-scripts"/);
  });
});
