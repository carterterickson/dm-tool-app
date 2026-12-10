import { describe, expect, it } from "vitest";
import { emptyCombat, reduce } from "@/features/combat/combat";
import { tvInitiative, tvTokens } from "@/features/display/protocol";
import { assetEntity, assetGroup, autoTags, baseName, faceFirst, fitWithin, formatBytes, gridFromName, kindFromMime, matchesQuery, niceName } from "@/features/assets/files";
import { cellAt, defaultGrid, distanceFeet, fitGrid, hexAt, hexCenter, inTemplate, pointInPolygon, readGrid, rectPoints, snapBox, snapToken } from "@/features/maps/geometry";
import { emptyMapState, hpBand, isRevealed, readMapState, reduceMap, tokensFromCombat, type FogOp, type MapState } from "@/features/maps/state";

const g = defaultGrid(); // 70 px squares, 5 ft
const room = (id: string, op: "reveal" | "hide", x0: number, y0: number, x1: number, y1: number): FogOp => ({
  id,
  op,
  kind: "poly",
  points: rectPoints({ x: x0, y: y0 }, { x: x1, y: y1 }),
});

describe("grid", () => {
  it("finds cells and snaps tokens by size", () => {
    expect(cellAt(g, { x: 75, y: 139 })).toEqual({ col: 1, row: 1 });
    expect(snapToken(g, { x: 80, y: 100 }, 1)).toEqual({ x: 105, y: 105 });
    // A Large token covers 2×2 cells, so its center sits on a grid corner.
    expect(snapToken(g, { x: 150, y: 150 }, 2)).toEqual({ x: 140, y: 140 });
    expect(snapToken({ ...g, type: "none" }, { x: 13, y: 17 }, 1)).toEqual({ x: 13, y: 17 });
  });

  it("measures with the 2024 diagonal rule (every square is 5 ft)", () => {
    expect(distanceFeet(g, { x: 35, y: 35 }, { x: 35 + 70 * 3, y: 35 })).toBe(15);
    expect(distanceFeet(g, { x: 35, y: 35 }, { x: 35 + 70 * 4, y: 35 + 70 * 4 })).toBe(20);
  });

  it("fits a grid from two clicks across N cells and keeps offsets inside one cell", () => {
    const fit = fitGrid(g, { x: 110, y: 50 }, { x: 410, y: 350 }, 6);
    expect(fit.size).toBe(50);
    expect(fit.offsetX).toBe(10);
    expect(fit.offsetY).toBe(0);
  });

  it("repairs a stored grid", () => {
    expect(readGrid({ size: -4, type: "weird" })).toMatchObject({ type: "square", size: 8, feet: 5 });
    expect(readGrid(null)).toEqual(defaultGrid());
  });

  it("knows spell areas: 15 ft cone, 20 ft sphere, 30 ft line", () => {
    const o = { x: 0, y: 0 };
    const east = { x: 100, y: 0 };
    expect(inTemplate(g, "cone", o, east, 15, { x: 200, y: 0 })).toBe(true);
    expect(inTemplate(g, "cone", o, east, 15, { x: 200, y: 110 })).toBe(false);
    expect(inTemplate(g, "cone", o, east, 15, { x: -10, y: 0 })).toBe(false);
    expect(inTemplate(g, "sphere", o, east, 20, { x: 0, y: 279 })).toBe(true);
    expect(inTemplate(g, "line", o, east, 30, { x: 400, y: 30 })).toBe(true);
    expect(inTemplate(g, "line", o, east, 30, { x: 400, y: 40 })).toBe(false);
  });
});

describe("fog of war", () => {
  it("starts fully covered, reveals a room, and hide wins when it comes later", () => {
    let s = emptyMapState();
    expect(isRevealed(s.fog, { x: 50, y: 50 })).toBe(false);
    s = reduceMap(s, { type: "fog", op: room("a", "reveal", 0, 0, 300, 300) });
    expect(isRevealed(s.fog, { x: 50, y: 50 })).toBe(true);
    expect(isRevealed(s.fog, { x: 400, y: 50 })).toBe(false);
    s = reduceMap(s, { type: "fog", op: room("b", "hide", 0, 0, 100, 100) });
    expect(isRevealed(s.fog, { x: 50, y: 50 })).toBe(false);
    expect(isRevealed(s.fog, { x: 200, y: 200 })).toBe(true);
    s = reduceMap(s, { type: "fog-undo" });
    expect(isRevealed(s.fog, { x: 50, y: 50 })).toBe(true);
  });

  it("brush strokes reveal along their path", () => {
    const s = reduceMap(emptyMapState(), {
      type: "fog",
      op: { id: "br", op: "reveal", kind: "brush", radius: 20, points: [{ x: 0, y: 0 }, { x: 200, y: 0 }] },
    });
    expect(isRevealed(s.fog, { x: 100, y: 15 })).toBe(true);
    expect(isRevealed(s.fog, { x: 100, y: 25 })).toBe(false);
  });

  it("ignores degenerate shapes and turns off cleanly", () => {
    let s = reduceMap(emptyMapState(), { type: "fog", op: { id: "x", op: "reveal", kind: "poly", points: [{ x: 0, y: 0 }] } });
    expect(s.fog.ops).toHaveLength(0);
    s = reduceMap(s, { type: "fog-toggle", enabled: false });
    expect(isRevealed(s.fog, { x: 1, y: 1 })).toBe(true);
  });

  it("reads stored state defensively", () => {
    expect(readMapState({ tokens: [null, { id: "t" }], fog: { ops: [{ kind: "nope" }] } })).toEqual({
      tokens: [{ id: "t" }],
      fog: { enabled: true, ops: [] },
      areas: [],
      drawings: [],
    });
  });
});

describe("TV display stays player-safe", () => {
  const combat = () => {
    let c = reduce(emptyCombat(), {
      type: "add",
      combatants: [
        { id: "rook", name: "Rook", side: "pc", init: 15, hpMax: 30 },
        { id: "g1", name: "Goblin Boss", side: "foe", init: 12, hpMax: 20, hp: 9 },
        { id: "g2", name: "Hidden Assassin", side: "foe", init: 10, hpMax: 10 },
      ],
    });
    c = reduce(c, { type: "start" });
    return c;
  };

  it("drops hidden tokens and tokens under fog, and never sends exact HP", () => {
    let s: MapState = emptyMapState();
    s = reduceMap(s, { type: "fog", op: room("a", "reveal", 0, 0, 300, 300) });
    s = { ...s, tokens: [
      { id: "1", name: "Rook", x: 35, y: 35, cells: 1, side: "pc", combatantId: "rook" },
      { id: "2", name: "Goblin Boss", x: 105, y: 35, cells: 1, side: "foe", combatantId: "g1" },
      { id: "3", name: "Hidden Assassin", x: 600, y: 35, cells: 1, side: "foe", combatantId: "g2" },
      { id: "4", name: "Invisible imp", x: 175, y: 35, cells: 1, side: "foe", hidden: true },
    ] };
    const tv = tvTokens(s, combat());
    expect(tv.map((t) => t.name)).toEqual(["Rook", "Goblin Boss"]);
    expect(tv[0].active).toBe(true);
    expect(tv[1].band).toBe("bloodied");
    expect(JSON.stringify(tv)).not.toMatch(/hp|Assassin|imp/i);
  });

  it("initiative shows bands, the active turn, and can hide foe names", () => {
    const scene = tvInitiative(combat(), { hideFoeNames: true });
    expect(scene.mode).toBe("initiative");
    if (scene.mode !== "initiative") return;
    expect(scene.rows.map((r) => r.name)).toEqual(["Rook", "Enemy 1", "Enemy 2"]);
    expect(scene.rows[0].active).toBe(true);
    expect(scene.rows[1].band).toBe("bloodied");
    expect(hpBand(0, 10)).toBe("down");
  });

  it("places every combatant from the tracker once (encounter → map)", () => {
    const s = emptyMapState();
    const tokens = tokensFromCombat(s, combat(), g, { x: 35, y: 35 });
    expect(tokens.map((t) => t.name)).toEqual(["Rook", "Goblin Boss", "Hidden Assassin"]);
    expect(tokens[1].y).toBe(35 + 140);
    const again = tokensFromCombat({ ...s, tokens }, combat(), g, { x: 35, y: 35 });
    expect(again).toHaveLength(0);
  });
});

describe("asset files", () => {
  it("groups assets by type", () => {
    expect(assetGroup({ kind: "other", tags: ["3d", "model"] })).toBe("3D models");
    expect(assetGroup({ kind: "image", tags: ["3d", "render"] })).toBe("3D models");
    expect(assetGroup({ kind: "image", tags: ["map", "forest"] })).toBe("Places and maps");
    expect(assetGroup({ kind: "image", tags: ["ai", "full body"] })).toBe("People");
    expect(assetGroup({ kind: "image", tags: ["ai", "scene"] })).toBe("Other pictures");
    expect(assetGroup({ kind: "image", tags: ["ai"] }, "pc")).toBe("People");
    expect(assetGroup({ kind: "image", tags: [] }, "location")).toBe("Places and maps");
    expect(assetGroup({ kind: "image", tags: [] }, "item")).toBe("Items and handouts");
    expect(assetGroup({ kind: "pdf", tags: [] })).toBe("Items and handouts");
    expect(assetGroup({ kind: "audio", tags: [] })).toBe("Audio");
  });

  it("tags from filenames", () => {
    expect(autoTags("Forest_Ambush-Map_30x20_night.jpg")).toEqual(["forest", "ambush", "map", "30x20", "night"]);
    expect(autoTags("OldInn copy FINAL.png")).toEqual(["old", "tavern"]);
    expect(niceName("Forest_Ambush-Map_30x20.jpg")).toBe("Forest Ambush Map 30x20");
    expect(gridFromName("cave_22x30_gridless.webp")).toEqual({ cols: 22, rows: 30 });
    expect(gridFromName("portrait_1x1.png")).toBeNull();
  });

  it("sizes, kinds and search", () => {
    expect(fitWithin(8000, 4000, 6000)).toEqual({ width: 6000, height: 3000 });
    expect(fitWithin(300, 200, 6000)).toEqual({ width: 300, height: 200 });
    expect(kindFromMime("audio/ogg")).toBe("audio");
    expect(kindFromMime("application/pdf")).toBe("pdf");
    expect(formatBytes(1536)).toBe("2 KB");
    expect(formatBytes(5 * 1024 ** 2)).toBe("5.0 MB");
    expect(matchesQuery({ name: "Old Mill", tags: ["tavern"], folder: "Act 1" }, "mill act")).toBe(true);
    expect(matchesQuery({ name: "Old Mill", tags: ["tavern"], folder: "" }, "forest")).toBe(false);
  });
});

describe("M4 follow-ups: hexes, rooms, drawings", () => {
  const hex = { ...defaultGrid(), type: "hex" as const };
  it("hex grid: snaps to centers and counts hexes", async () => {
    const { hexAt, hexCenter, hexDistance } = await import("@/features/maps/geometry");
    const c = hexCenter(hex, 3, 2);
    expect(hexAt(hex, { x: c.x + 5, y: c.y - 5 })).toEqual({ q: 3, r: 2 });
    expect(snapToken(hex, { x: c.x + 10, y: c.y + 10 }, 1)).toEqual(c);
    expect(hexDistance({ q: 0, r: 0 }, { q: 3, r: -1 })).toBe(3);
    expect(distanceFeet(hex, hexCenter(hex, 0, 0), hexCenter(hex, 2, 2))).toBe(20);
  });

  it("a saved room reveals and hides in one action", async () => {
    const { areaRevealed } = await import("@/features/maps/state");
    let s = reduceMap(emptyMapState(), { type: "area-add", area: { id: "r1", label: "Crypt", points: rectPoints({ x: 0, y: 0 }, { x: 200, y: 200 }) } });
    expect(areaRevealed(s.fog, s.areas[0])).toBe(false);
    s = reduceMap(s, { type: "area-fog", id: "r1", op: "reveal" });
    expect(isRevealed(s.fog, { x: 100, y: 100 })).toBe(true);
    expect(s.fog.ops.at(-1)?.label).toBe("Crypt");
    s = reduceMap(s, { type: "area-fog", id: "r1", op: "hide" });
    expect(areaRevealed(s.fog, s.areas[0])).toBe(false);
  });

  it("DM-only drawings never go to the TV", async () => {
    const { tvDrawings } = await import("@/features/display/protocol");
    let s = reduceMap(emptyMapState(), { type: "draw", drawing: { id: "a", kind: "text", at: { x: 0, y: 0 }, text: "Trap!", color: "#fff", size: 20, dmOnly: true } });
    s = reduceMap(s, { type: "draw", drawing: { id: "b", kind: "line", points: [{ x: 0, y: 0 }, { x: 9, y: 9 }], color: "#fff" } });
    expect(tvDrawings(s).map((d) => d.id)).toEqual(["b"]);
    expect(reduceMap(s, { type: "draw-undo" }).drawings.map((d) => d.id)).toEqual(["a"]);
  });
});

describe("world maps", () => {
  it("reads features, measures routes and travel days, and filters for the TV", async () => {
    const { readFeatures, pathMiles, travelDays, tvFeatures } = await import("@/features/maps/world");
    const fs = readFeatures([
      { id: "p1", kind: "pin", at: { x: 10, y: 10 }, label: "Duskport", color: "#fff", layer: "places", visibility: "party", icon: "⌂", entityId: "e1", childMapId: "m2" },
      { id: "p2", kind: "pin", at: { x: 50, y: 10 }, label: "Lich lair", color: "#fff", layer: "secrets", visibility: "party", icon: "☠" },
      { id: "p3", kind: "pin", at: { x: 60, y: 10 }, label: "Smugglers' cove", color: "#fff", layer: "places", visibility: "dm", icon: "?" },
      { id: "r1", kind: "route", points: [{ x: 0, y: 0 }, { x: 300, y: 400 }], label: "Salt road", color: "#fff", layer: "travel", visibility: "party" },
      { id: "bad", kind: "region", points: [{ x: 0, y: 0 }] },
      null,
    ]);
    expect(fs.map((f) => f.id)).toEqual(["p1", "p2", "p3", "r1"]);
    expect(pathMiles([{ x: 0, y: 0 }, { x: 300, y: 400 }], 12)).toBe(60);
    expect(travelDays(60)).toEqual({ foot: 2.5, fast: 2, ship: 1.3 });
    const tv = tvFeatures(fs, new Set(["places", "travel", "secrets"]));
    expect(tv.map((f) => f.id)).toEqual(["p1", "r1"]);
    expect(JSON.stringify(tv)).not.toMatch(/e1|m2/);
    expect(tvFeatures(fs, new Set(["places"])).map((f) => f.id)).toEqual(["p1"]);
  });
});

import { frameAssembler, frameParts, newPairCode, readPairCode } from "@/features/display/remote";

describe("TV pairing", () => {
  it("makes and reads codes, ignoring case and dashes", () => {
    const c = newPairCode();
    expect(c).toMatch(/^[A-Z2-9]{6}$/);
    expect(readPairCode(`${c.slice(0, 3).toLowerCase()}-${c.slice(3)} `)).toBe(c);
    expect(readPairCode("AB-12")).toBeNull();
    expect(readPairCode("ABCDE0")).toBeNull(); // 0 is not in the alphabet (looks like O)
  });

  it("splits a large frame into chunks and puts it back together in any order", async () => {
    const bytes = new Uint8Array(300_000).map((_, i) => (i * 7) % 256);
    const parts = await frameParts({ type: "frame", mapId: "m", frame: 3, width: 1000, height: 800, blob: new Blob([bytes], { type: "image/webp" }) });
    expect(parts.length).toBeGreaterThan(2);
    let got: Blob | null = null;
    const put = frameAssembler((f) => (got = f.blob));
    for (const p of [...parts].reverse()) if (p.type === "frame-part") put(p);
    expect(got).not.toBeNull();
    expect(new Uint8Array(await got!.arrayBuffer())).toEqual(bytes);
  });
});

import { bumpClock, guessArea, nextKey, rollWanderer, sortRooms } from "@/features/dungeons/types";

describe("dungeon rooms", () => {
  const r = (name: string, key?: string) => ({ name, fields: (key ? { key } : {}) as Record<string, string> });
  it("sorts rooms by key and finds the next key", () => {
    expect(sortRooms([r("Shrine", "3"), r("Unnumbered"), r("Stairs", "1"), r("Store", "10")]).map((x) => x.name)).toEqual(["Stairs", "Shrine", "Store", "Unnumbered"]);
    expect(nextKey([r("a", "3"), r("b", "7"), r("c")])).toBe(8);
  });
  it("guesses the map area by key or name, never 1 for 10", () => {
    const areas = [{ id: "x", label: "10. Vault" }, { id: "y", label: "1. Stairs" }, { id: "z", label: "Cistern" }];
    expect(guessArea(r("Stairs", "1"), areas)?.id).toBe("y");
    expect(guessArea(r("Vault", "10"), areas)?.id).toBe("x");
    expect(guessArea(r("Cistern", "5"), areas)?.id).toBe("z");
    expect(guessArea(r("Nowhere", "9"), areas)).toBeUndefined();
  });
  it("rolls a wandering monster line and bumps the alarm clock within bounds", () => {
    expect(rollWanderer("1. Rats\n2) Goblins\n- Zombie", () => 0.5)).toEqual({ line: "Goblins", roll: 2, of: 3 });
    expect(rollWanderer("  \n")).toBeNull();
    expect(bumpClock("5/6", 1)).toBe("6/6");
    expect(bumpClock("6/6", 1)).toBe("6/6");
    expect(bumpClock("0/4", -1)).toBe("0/4");
    expect(bumpClock(undefined, 1)).toBe("1/6");
  });
});

import { followPlace, placePin } from "@/features/maps/world";

describe("followPlace (T-08.01.07)", () => {
  const pin = (id: string, x: number, entityId?: string) => ({ id, kind: "pin" as const, label: id, icon: "●", color: "#000", layer: "places" as const, visibility: "party" as const, at: { x, y: 0 }, entityId });
  const party = { id: "y", kind: "party" as const, label: "Party", color: "#00f", layer: "party" as const, visibility: "party" as const, at: { x: 5, y: 0 }, trail: [] };

  it("moves the marker to the current place's pin and keeps the trail", () => {
    const out = followPlace([pin("a", 100, "place-1"), party], "place-1");
    const m = out.find((f) => f.kind === "party");
    expect(m && m.kind === "party" && m.at).toEqual({ x: 100, y: 0 });
    expect(m && m.kind === "party" && m.trail).toEqual([{ x: 5, y: 0 }]);
  });
  it("adds a marker when there is none", () => {
    expect(followPlace([pin("a", 100, "place-1")], "place-1").some((f) => f.kind === "party")).toBe(true);
  });
  it("changes nothing without a linked pin, or when already there", () => {
    const fs = [pin("a", 100), party];
    expect(followPlace(fs, "place-1")).toBe(fs);
    expect(followPlace(fs, null)).toBe(fs);
    const there = [pin("a", 5, "place-1"), party];
    expect(followPlace(there, "place-1")).toBe(there);
  });
  it("finds a linked place pin by id", () => {
    expect(placePin([pin("a", 1, "p")], "a")?.entityId).toBe("p");
    expect(placePin([pin("a", 1)], "a")).toBeUndefined();
  });
});

describe("same person's assets sit together (#499)", () => {
  const sera = { id: "e1", name: "Seraphine Vold", type: "pc" };
  const byId = new Map([[sera.id, sera]]);
  const byName = new Map([[baseName(sera.name), sera]]);
  it("matches a linked entry, then a file named after the entry", () => {
    expect(assetEntity({ name: "Seraphine (PC)", links: [{ entityId: "e1", role: "portrait" }] }, byId, byName)).toBe(sera);
    expect(assetEntity({ name: "Seraphine Vold (Rapid Assets)", links: [] }, byId, byName)).toBe(sera);
    expect(assetEntity({ name: "seraphine_vold.webp", links: [] }, byId, byName)).toBe(sera);
    expect(assetEntity({ name: "Mara Vey", links: [] }, byId, byName)).toBeNull();
  });
  it("crops tall pictures from the top", () => {
    expect(faceFirst({ width: 800, height: 1400, tags: [] })).toBe(true);
    expect(faceFirst({ width: 1600, height: 900, tags: [] })).toBe(false);
    expect(faceFirst({ width: null, height: null, tags: ["full body"] })).toBe(true);
  });
});

describe("reveal box snaps to the grid", () => {
  it("squares: covers every square from start to pointer", () => {
    const g = defaultGrid(); // 70 px squares
    expect(snapBox(g, { x: 75, y: 80 }, { x: 200, y: 150 })).toEqual(rectPoints({ x: 70, y: 70 }, { x: 210, y: 210 }));
    // Dragged up and left gives the same block.
    expect(snapBox(g, { x: 200, y: 150 }, { x: 75, y: 80 })).toEqual(rectPoints({ x: 70, y: 70 }, { x: 210, y: 210 }));
    // A click without a drag is one square.
    expect(snapBox(g, { x: 10, y: 10 }, { x: 10, y: 10 })).toEqual(rectPoints({ x: 0, y: 0 }, { x: 70, y: 70 }));
  });

  it("hexes: one outline around whole hexes, and only those", () => {
    const g = { ...defaultGrid(), type: "hex" as const };
    const a = hexCenter(g, 2, 1);
    const b = hexCenter(g, 3, 4);
    const poly = snapBox(g, a, b);
    expect(poly.length).toBeGreaterThan(6);
    const col = (h: { q: number; r: number }) => h.q + Math.floor(h.r / 2);
    const c0 = Math.min(col({ q: 2, r: 1 }), col({ q: 3, r: 4 }));
    const c1 = Math.max(col({ q: 2, r: 1 }), col({ q: 3, r: 4 }));
    for (let r = -1; r <= 7; r++)
      for (let q = -4; q <= 9; q++) {
        const want = r >= 1 && r <= 4 && col({ q, r }) >= c0 && col({ q, r }) <= c1;
        expect(pointInPolygon(hexCenter(g, q, r), poly), `hex ${q},${r}`).toBe(want);
      }
    // A click is the one hex under it.
    const one = snapBox(g, a, a);
    expect(one).toHaveLength(6);
    expect(hexAt(g, a)).toEqual({ q: 2, r: 1 });
  });

  it("no grid: the box as dragged", () => {
    const g = { ...defaultGrid(), type: "none" as const };
    expect(snapBox(g, { x: 5, y: 6 }, { x: 50, y: 60 })).toEqual(rectPoints({ x: 5, y: 6 }, { x: 50, y: 60 }));
  });
});

describe("hex box on a fitted (fractional) grid", () => {
  it("still traces one clean outline around exactly the chosen hexes", () => {
    const g = { ...defaultGrid(), type: "hex" as const, size: 70.3, offsetX: 0.5, offsetY: 0 };
    const poly = snapBox(g, hexCenter(g, 0, 0), hexCenter(g, 2, 4));
    const col = (h: { q: number; r: number }) => h.q + Math.floor(h.r / 2);
    for (let r = -1; r <= 6; r++)
      for (let q = -5; q <= 6; q++) {
        const want = r >= 0 && r <= 4 && col({ q, r }) >= 0 && col({ q, r }) <= 4;
        expect(pointInPolygon(hexCenter(g, q, r), poly), `hex ${q},${r}`).toBe(want);
      }
  });
});
