// Save goes back to the page the edit came from (review #542), only inside the same world.
import { describe, expect, it } from "vitest";
import { backPath, editHref } from "@/lib/back-path";

const W = "11111111-1111-1111-1111-111111111111";
describe("backPath", () => {
  it("keeps a path in the same world", () => {
    expect(backPath(W, `/w/${W}/c/x/story/mysteries`)).toBe(`/w/${W}/c/x/story/mysteries`);
  });
  it("refuses anything else", () => {
    for (const bad of ["https://evil.example", "//evil.example", `/w/other/c/x`, `/w/${W}//evil`, `/w/${W}/\\evil`, 42, undefined]) expect(backPath(W, bad)).toBeNull();
  });
  it("editHref carries it", () => {
    expect(editHref(W, "e1", `/w/${W}/c/x/story/mysteries`, "#ef-arc_question")).toBe(`/w/${W}/lore/e1/edit?back=${encodeURIComponent(`/w/${W}/c/x/story/mysteries`)}#ef-arc_question`);
  });
});
