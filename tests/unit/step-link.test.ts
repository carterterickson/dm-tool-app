import { describe, expect, it } from "vitest";
import { keepStep, linkStep } from "@/lib/step-link";

describe("step links", () => {
  it("moves a /sample link's #step into the query, so a client-side redirect keeps it", () => {
    expect(keepStep("/sample/s/4#step=blocks")).toBe("/sample/s/4?step=blocks");
    expect(keepStep("/sample/c/setup?x=1#step=town")).toBe("/sample/c/setup?x=1&step=town");
    expect(keepStep("/sample/s/4")).toBe("/sample/s/4");
    expect(keepStep("/w/1/lore#top")).toBe("/w/1/lore#top");
  });
  it("reads the step from the query or the hash", () => {
    expect(linkStep({ search: "?step=deepen", hash: "" })).toBe("deepen");
    expect(linkStep({ search: "", hash: "#step=freeze_kit" })).toBe("freeze_kit");
    expect(linkStep({ search: "", hash: "" })).toBeNull();
  });
});
