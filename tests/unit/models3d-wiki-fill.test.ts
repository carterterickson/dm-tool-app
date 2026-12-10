import { describe, expect, it } from "vitest";
import { mergeWikiFill, wikiFillFields } from "@/features/models3d/wiki-fill-fields";

describe("wiki fill for 3D and picture requests (note #516)", () => {
  it("asks only for free-text fields, never chips, colours, pictures or detail level", () => {
    const keys = wikiFillFields("character").map((f) => f.key);
    expect(keys).toEqual(expect.arrayContaining(["ancestry", "face", "outfit", "materials", "wear", "pose", "must"]));
    for (const k of ["use", "print_scale", "level", "colors", "ref_pics", "refs", "oneline"]) expect(keys).not.toContain(k);
    expect(wikiFillFields("building").map((f) => f.key)).not.toContain("inside");
    expect(wikiFillFields("place").map((f) => f.key)).not.toContain("camera");
  });

  it("fills empty fields only and keeps what the DM typed", () => {
    const { answers, filled } = mergeWikiFill({ face: "My face note", pose: "" }, { face: "Wiki face", pose: "Wringing a rag", wear: "  ", hair: "Grey, cropped" });
    expect(answers).toEqual({ face: "My face note", pose: "Wringing a rag", hair: "Grey, cropped" });
    expect(filled).toEqual(["pose", "hair"]);
  });
});
