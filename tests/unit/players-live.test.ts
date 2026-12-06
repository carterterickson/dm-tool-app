import { describe, expect, it } from "vitest";
import type { DisplayMessage, DisplayScene } from "@/features/display/protocol";
import { framePath, nextState, playerTopic, readFrame, readScene, relayPlan, tableTopic, toPhoneScene } from "@/features/players/live";

const C = "20000000-0000-0000-0000-000000000001";
const map: DisplayScene = {
  mode: "map",
  mapId: "m1",
  frame: 2,
  width: 100,
  height: 100,
  grid: { type: "square", size: 10, offsetX: 0, offsetY: 0, feet: 5 },
  tokens: [
    { id: "a", name: "Mira", x: 5, y: 5, cells: 1, color: "#fff", img: "blob:http://x/1" },
    { id: "b", name: "Ogre", x: 15, y: 5, cells: 2, color: "#f00", img: "https://cdn.example/ogre.webp" },
  ],
};

describe("live phone protocol", () => {
  it("names topics and frame paths by campaign", () => {
    expect(tableTopic(C)).toBe(`play:${C}`);
    expect(playerTopic(C, "u1")).toBe(`play:${C}:u1`);
    expect(framePath(C, "m1")).toBe(`${C}/map-m1.webp`);
  });

  it("never sends a local blob URL off the DM's machine", () => {
    const img = toPhoneScene({ mode: "image", src: "blob:http://localhost/abc", caption: "The idol" });
    expect(img).toEqual({ mode: "title", title: "The idol", subtitle: expect.any(String) });
    const m = toPhoneScene(map);
    expect(m.mode === "map" && m.tokens.map((t) => t.img)).toEqual([undefined, "https://cdn.example/ogre.webp"]);
    const h = toPhoneScene({ mode: "handout", handout: { title: "Letter", style: "letter", body: "Hi", image: "blob:http://x/2" } });
    expect(h.mode === "handout" && h.handout.image).toBeNull();
    const remote: DisplayScene = { mode: "image", src: "data:image/png;base64,AA" };
    expect(toPhoneScene(remote)).toBe(remote);
  });

  it("plans one relay step per TV message", () => {
    const blob = new Blob(["x"], { type: "image/webp" });
    const frame: DisplayMessage = { type: "frame", mapId: "m1", frame: 4, blob, width: 100, height: 80 };
    expect(relayPlan(frame, C)).toMatchObject({ kind: "frame", path: `${C}/map-m1.webp`, frame: 4, width: 100, height: 80 });
    expect(relayPlan({ type: "hello" }, C)).toEqual({ kind: "skip" });
    expect(relayPlan({ type: "ping", x: 1, y: 2, at: 0 }, C)).toEqual({ kind: "ping", x: 1, y: 2 });
  });

  it("reads stored state defensively", () => {
    expect(readScene({})).toBeNull();
    expect(readScene([])).toBeNull();
    expect(readScene({ mode: "hack" })).toBeNull();
    expect(readScene({ mode: "blackout" })).toEqual({ mode: "blackout" });
    expect(readFrame({ path: "p", mapId: "m", frame: 1 })).toMatchObject({ frame: 1 });
    expect(readFrame({ path: "p" })).toBeNull();
  });

  it("keeps the last turn order while the TV shows a map", () => {
    const order: DisplayScene = { mode: "initiative", round: 1, rows: [] };
    const s1 = nextState({ scene: null, initiative: null }, order);
    const s2 = nextState(s1, map);
    expect(s2).toEqual({ scene: map, initiative: order });
  });
});
