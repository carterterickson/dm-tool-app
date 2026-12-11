import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const runAi = vi.fn();
vi.mock("@/features/ai/client", () => ({ runAi: (...a: unknown[]) => runAi(...a) }));
const saved: { spot: string; text: string }[] = [];
vi.mock("@/features/worlds/data", () => ({
  requireUser: async () => ({
    supabase: {
      from: () => ({
        select: () => ({ eq: () => ({ eq: (_: string, spot: string) => ({ limit: () => ({ maybeSingle: async () => ({ data: saved.find((r) => r.spot === spot) ?? null }) }) }) }) }),
        insert: async (row: { spot: string; text: string }) => void saved.push(row),
      }),
    },
  }),
}));

import { lookSentences, requestText } from "@/features/models3d/known-looks";
import { loreLooksFor } from "@/features/models3d/lore-looks";
import { picturePrompt, tripoPrompt } from "@/features/models3d/tripo-prompt";
import { DIRECTOR_SYSTEM } from "@/features/ai/picture-director-prompt";

const W = "00000000-0000-4000-8000-000000000001";

describe("known look of ANY thing named (Carter, Dec 11)", () => {
  beforeEach(() => runAi.mockReset());

  it("asks Claude for things the fixed list doesn't know, then reuses the saved answer", async () => {
    runAi.mockResolvedValue({ ok: true, data: { looks: [{ name: "dwarven forge hall", look: "carved from living stone, rune-cut pillars, glowing forges." }] } });
    const a = { oneline: "The forge hall under Khazgar", area: "A vast hall" };
    const first = await loreLooksFor(W, "place", a);
    expect(first).toEqual(["Dwarven forge hall look: carved from living stone, rune-cut pillars, glowing forges."]);
    expect(runAi.mock.calls[0][0].system).toMatch(/doesn't know fantasy/);
    // A new server (no memory) reads the saved answer instead of asking again.
    vi.resetModules();
    const again = await (await import("@/features/models3d/lore-looks")).loreLooksFor(W, "place", a);
    expect(again).toEqual(first);
    expect(runAi).toHaveBeenCalledTimes(1);
    expect(picturePrompt({ kind: "place", answers: a, looks: first })).toMatch(/rune-cut pillars/);
  });

  it("falls back to the fixed list without AI", async () => {
    runAi.mockResolvedValue({ ok: false, error: "off" });
    const looks = await loreLooksFor(W, "character", { oneline: "A tiefling bard", ancestry: "Tiefling" });
    expect(looks.join(" ")).toMatch(/red skin/);
  });

  it("looks go into the 3D prompt for objects and buildings too", () => {
    const p = tripoPrompt({ kind: "artifact", answers: { oneline: "Vexx's phylactery" }, looks: ["Lich's phylactery look: a small sealed iron box etched with dark runes."] }).prompt;
    expect(p).toMatch(/dark runes/);
  });

  it("the picture director spells out what everyone knows", () => {
    expect(DIRECTOR_SYSTEM).toMatch(/tiefling's red skin/);
  });

  it("trims and shapes the AI's answer", () => {
    expect(lookSentences([{ name: " owlbear ", look: "owl head, bear body." }, { name: "", look: "x" }])).toEqual(["Owlbear look: owl head, bear body."]);
    expect(requestText("character", { oneline: "x", refs: "http://a", ancestry: "Elf" })).toBe("Kind: character\noneline: x\nancestry: Elf");
    // Codex on #582: a colour set for a part is the DM's word on it.
    expect(requestText("character", { ancestry: "Tiefling", colors: "#0000ff skin" })).toContain("colors: #0000ff skin");
  });
});
