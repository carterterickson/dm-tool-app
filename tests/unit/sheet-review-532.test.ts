import { describe, expect, it } from "vitest";
import { derive, legacyStats, readSheet } from "@/features/players/sheet5e/derive";
import { exchange } from "@/features/players/sheet5e/limited";
import { statsFromSheet } from "@/features/party/sheet-stats";

const coins = { cp: 0, sp: 0, ep: 0, gp: 10, pp: 0 };

describe("coin converter (card #532)", () => {
  it("swaps gold for silver at 1:10", () => {
    expect(exchange(coins, 3, "gp", "sp")).toEqual({ cp: 0, sp: 30, ep: 0, gp: 7, pp: 0 });
  });
  it("keeps the leftover as copper", () => {
    expect(exchange({ ...coins, sp: 15 }, 15, "sp", "gp")).toEqual({ cp: 50, sp: 0, ep: 0, gp: 11, pp: 0 });
  });
  it("refuses more than the purse holds, nothing, or the same coin", () => {
    expect(exchange(coins, 11, "gp", "sp")).toBeNull();
    expect(exchange(coins, 0, "gp", "sp")).toBeNull();
    expect(exchange(coins, 1, "gp", "gp")).toBeNull();
    expect(exchange(coins, 1, "cp", "gp")).toBeNull();
    // 1,000 pp would be 1,000,000 cp: more than the sheet saves.
    expect(exchange({ ...coins, pp: 1000 }, 1000, "pp", "cp")).toBeNull();
  });
});

describe("Other features (card #532)", () => {
  it("splits a name-only list and drops names the sheet already shows", () => {
    const s = readSheet({ species: "elf", cls: "wizard", level: 1, extraFeatures: [{ name: "Darkvision, Lucky Charm", text: "" }, { name: "Old map", text: "Shows the vault." }] });
    const other = derive(s).features.find((g) => g.group === "Other")?.items ?? [];
    expect(other.map((f) => f.name)).toEqual(["Lucky Charm", "Old map"]);
  });
});

describe("Party stats from players' sheets (card #534)", () => {
  it("works the numbers out from a full sheet", () => {
    const sheet = readSheet({ species: "elf", cls: "wizard", level: 5, scores: { str: 8, dex: 14, con: 14, int: 17, wis: 12, cha: 10 } });
    const st = statsFromSheet({ dnd5e: sheet })!;
    const flat = legacyStats(sheet, derive(sheet));
    expect(st.ac).toBe(flat.ac);
    expect(st.init).toBe("2");
    expect(st.passive_insight).toBe(String(derive(sheet).passive.insight));
    expect(st.saves).toMatch(/Int \+6/);
  });
  it("reads an older short sheet as typed, and nothing from an empty one", () => {
    expect(statsFromSheet({ ac: "13", hp_max: "21", class: "Warlock" })).toEqual({ ac: "13", hp_max: "21" });
    expect(statsFromSheet({})).toBeNull();
  });
});
