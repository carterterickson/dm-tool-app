import { describe, expect, it } from "vitest";
import { embedHref, viewFor } from "@/features/cockpit/run-viewer";

describe("Run viewer", () => {
  it("gives maps and sites the large view, everything else the panel", () => {
    expect(viewFor("/w/a/maps/m1").size).toBe("large");
    expect(viewFor("/w/a/maps").size).toBe("large");
    expect(viewFor("/w/a/sites/s1").size).toBe("large");
    expect(viewFor("/w/a/lore/e1").size).toBe("panel");
    expect(viewFor("/w/a/handouts?s=1").size).toBe("panel");
  });
  it("adds embed=1 and keeps the query and hash", () => {
    expect(embedHref("/w/a/lore/e1")).toBe("/w/a/lore/e1?embed=1");
    expect(embedHref("/w/a/lore/new?type=scene")).toBe("/w/a/lore/new?type=scene&embed=1");
    expect(embedHref("/w/a/lore/e1#notes")).toBe("/w/a/lore/e1?embed=1#notes");
  });
});
