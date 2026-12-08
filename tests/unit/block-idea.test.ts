import { describe, expect, it } from "vitest";
import { blockIdeaPrompt, cleanIdeas } from "@/features/sessions/block-idea";

describe("Make one for me (Plan tonight)", () => {
  it("keeps known types, fixes an unknown variant, and drops unknown types", () => {
    const out = cleanIdeas([
      { name: "Bargain", type: "Talk", variant: "bargain", summary: "s", why: "w" },
      { name: "Odd", type: "fight", variant: "tea party", summary: "s", why: "w" },
      { name: "Nope", type: "dance-off", variant: "x", summary: "s", why: "w" },
    ]);
    expect(out.map((x) => [x.type, x.variant])).toEqual([
      ["talk", "bargain"],
      ["fight", "ambush"],
    ]);
  });

  it("asks for the slot's job and lists tonight, threads and the DM's wish", () => {
    const { system, prompt } = blockIdeaPrompt({ job: "showdown", tonight: ["Fire at the Eel (fight)"], threads: ["Who cut the lamp?"], spotlight: ["Rook"], situations: [], wish: "on the rooftops", previous: [], related: "" });
    expect(system).toContain("Showdown");
    expect(system).toContain("heist or sneak");
    expect(prompt).toContain("Fire at the Eel");
    expect(prompt).toContain("Who cut the lamp?");
    expect(prompt).toContain("on the rooftops");
  });
});
