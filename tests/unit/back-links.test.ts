import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isBarePath } from "@/features/shell/area";
import { parentOf, parentRule } from "@/features/shell/parent";

// Walks every page in src/app and checks that each one below a tab has a way back up
// (Carter, Dec 2: "I need back links everywhere").

const APP = join(process.cwd(), "src/app");

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return pages(full);
    return name === "page.tsx" ? [full] : [];
  });
}

/** A sample URL for a page file: route groups dropped, [param] filled in. */
function sampleUrl(file: string): string {
  const parts = file
    .slice(APP.length, -"/page.tsx".length)
    .split("/")
    .filter((p) => p && !/^\(.*\)$/.test(p))
    .map((p) => (p.startsWith("[[...") ? "calendar" : p.startsWith("[") ? `${p.replace(/\W/g, "")}1` : p));
  return `/${parts.join("/")}`;
}

// Standalone pages outside the app shells: sign-in, invites, the TV screen, the world picker.
const STANDALONE = new Set(["/", "/login", "/privacy", "/credits", "/guide", "/capture", "/join/token1", "/tv", "/worlds"]);

const all = pages(APP)
  .filter((f) => !f.includes("/dev/"))
  .map((file) => ({ file, url: sampleUrl(file) }));

describe("back links", () => {
  it("finds the app's pages", () => {
    expect(all.length).toBeGreaterThan(60);
  });

  for (const { file, url } of all) {
    if (STANDALONE.has(url) || isBarePath(url)) continue;
    it(`${url} is a tab root or has a back link`, () => {
      const rule = parentRule(url);
      expect(rule, `no back-link rule for ${url}; add one in src/features/shell/parent.ts`).not.toBeUndefined();
      if (rule === "page") {
        expect(readFileSync(file, "utf8"), `${url} says it draws its own back link`).toMatch(/<BackLink\b/);
      }
    });
  }

  it("sends pages up one level", () => {
    expect(parentOf("/w/a/lore/new")).toEqual({ href: "/w/a/lore", label: "Wiki" });
    expect(parentOf("/w/a/c/b/story/arcs")).toEqual({ href: "/w/a/c/b/story", label: "Story" });
    expect(parentOf("/w/a/c/b/s/s1/recap")).toEqual({ href: "/w/a/c/b/remember", label: "After" });
    expect(parentOf("/w/a/maps/m1")).toEqual({ href: "/w/a/maps", label: "Maps" });
    expect(parentOf("/library/e/x")).toEqual({ href: "/library", label: "Books and rules" });
    expect(parentOf("/library/import/auto")).toEqual({ href: "/library/import", label: "Import" });
  });

  it("draws nothing on tab roots", () => {
    for (const root of ["/w/a/lore", "/w/a/inbox", "/w/a/c/b", "/w/a/c/b/run", "/w/a/c/b/s/s1/run", "/library", "/play/c1", "/play/c1/wiki"]) {
      expect(parentOf(root), root).toBeNull();
    }
  });
});
