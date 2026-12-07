import { describe, expect, it } from "vitest";
import { matchPages, pageIndex } from "@/features/shell/pages";

const pages = pageIndex("w1", "c1");
const labels = (q: string) => matchPages(pages, q).map((p) => p.label);

describe("page search", () => {
  it("finds pages by keyword, not only by name", () => {
    expect(labels("recap")).toEqual(expect.arrayContaining(["After the session", "Story so far (all recaps)"]));
    expect(labels("ai settings")[0]).toBe("AI settings");
    expect(labels("trash")).toContain("Changes & trash");
    expect(labels("initiative")).toContain("Run the table (cockpit)");
  });

  it("ranks a name match first and needs every word", () => {
    expect(labels("maps")[0]).toBe("Maps");
    expect(labels("zzz")).toEqual([]);
    expect(labels("")).toEqual([]);
  });

  it("builds world and campaign links; leaves campaign pages out with no campaign", () => {
    expect(pages.find((p) => p.label === "Memory quiz")?.href).toBe("/w/w1/c/c1/quiz");
    expect(pages.find((p) => p.label === "Maps")?.href).toBe("/w/w1/maps");
    expect(pageIndex("w1").some((p) => p.label === "Memory quiz")).toBe(false);
  });

  it("only links to pages that exist", async () => {
    const { existsSync } = await import("node:fs");
    for (const p of pageIndex("WORLD", "CAMP")) {
      const path = p.href.split("?")[0].replace("/w/WORLD", "/w/[worldId]").replace("/c/CAMP", "/c/[campaignId]");
      const dir = path.startsWith("/w/") || path.startsWith("/library") || path === "/ai" ? `src/app/(app)${path}` : `src/app${path}`;
      const build = dir.replace(/\/build(\/.*)?$/, "/build/[[...section]]");
      expect(existsSync(`${build}/page.tsx`), `${p.label}: ${build}/page.tsx`).toBe(true);
    }
  });
});
