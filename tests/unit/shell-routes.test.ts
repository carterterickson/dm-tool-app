import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// World pages get the sidebar from src/app/(app)/layout.tsx. A page added at
// src/app/w/... or src/app/library/... renders with no sidebar and no way back.
function pages(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? pages(join(dir, d.name)) : d.name === "page.tsx" ? [join(dir, d.name)] : [],
  );
}

describe("world pages sit inside the shell layout", () => {
  it("has no pages under src/app/w or src/app/library", () => {
    expect([...pages("src/app/w"), ...pages("src/app/library")]).toEqual([]);
  });
  it("no (app) page draws its own AppShell (that shows the sidebar twice)", () => {
    const doubled = pages("src/app/(app)").filter((p) => /<AppShell\b/.test(readFileSync(p, "utf8")));
    expect(doubled).toEqual([]);
  });
});
