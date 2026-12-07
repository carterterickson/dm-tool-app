import { describe, expect, it } from "vitest";
import { areaForPath, campaignInPath, isBarePath, shellContext } from "@/features/shell/area";

const W = "/w/w1";
const C = `${W}/c/c1`;

describe("areaForPath", () => {
  // Each row is a page and the area it lights (sidebar B, Dec 6: "lore" shows as Wiki, "remember" as After).
  it.each([
    [`${W}`, "home"],
    [`${W}/lore`, "lore"],
    [`${W}/lore/new`, "lore"],
    [`${W}/lore/e1`, "lore"],
    [`${W}/lore/e1/edit`, "lore"],
    [`${W}/build`, "workshop"],
    [`${W}/build/pantheon`, "workshop"],
    [`${W}/build/systems`, "settings"],
    [`${W}/import`, "settings"],
    [`${W}/export`, "settings"],
    [`${W}/history`, "settings"],
    [`${W}/settings`, "settings"],
    ["/ai", "settings"],
    [`${W}/inbox`, "inbox"],
    [`${W}/maps`, "maps"],
    [`${W}/maps/m1`, "maps"],
    [`${W}/assets`, "assets"],
    [`${W}/handouts`, "assets"],
    [`${C}`, "home"],
    [`${C}/prep`, "prep"],
    [`${C}/s/s1`, "prep"],
    [`${C}/encounters`, "prep"],
    [`${C}/encounters/e1`, "prep"],
    [`${C}/story`, "story"],
    [`${C}/story/arcs`, "story"],
    [`${C}/story/characters`, "story"],
    [`${C}/story/mysteries`, "story"],
    [`${C}/world`, "story"],
    [`${C}/run`, "run"],
    [`${C}/s/s1/run`, "run"],
    [`${C}/remember`, "remember"],
    [`${C}/chronicle`, "remember"],
    [`${C}/digest`, "remember"],
    [`${C}/quiz`, "remember"],
    [`${C}/s/s1/debrief`, "remember"],
    [`${C}/s/s1/after`, "remember"],
    [`${C}/s/s1/log`, "remember"],
    [`${C}/s/s1/recap`, "remember"],
    [`${C}/players`, "players"],
    ["/library", "lore"],
    ["/library/queue", "assets"],
    ["/library/import", "assets"],
    ["/library/monsters", "workshop"],
    ["/library/e/x1", "lore"],
    ["/worlds", undefined],
  ])("%s → %s", (path, area) => {
    expect(areaForPath(path)).toBe(area);
  });
});

describe("isBarePath", () => {
  it("leaves print pages, the news sheet and player-facing windows without the shell", () => {
    expect(isBarePath(`${W}/print`)).toBe(true);
    expect(isBarePath(`${C}/world/news`)).toBe(true);
    expect(isBarePath(`${C}/players/view/u1`)).toBe(true);
    expect(isBarePath(`${C}/players/live`)).toBe(true);
    expect(isBarePath(`${C}/players`)).toBe(false);
    expect(isBarePath(`${C}/world`)).toBe(false);
    expect(isBarePath(`${W}/lore`)).toBe(false);
  });
});

describe("campaignInPath", () => {
  it("reads the campaign id from campaign pages only", () => {
    expect(campaignInPath(`${C}/s/s1/run`)).toBe("c1");
    expect(campaignInPath(`${W}/lore`)).toBeUndefined();
  });
});

describe("shellContext", () => {
  const worlds = [
    { id: "w1", archived_at: null, campaigns: [{ id: "c1", archived_at: null }, { id: "c2", archived_at: null }] },
    { id: "w2", archived_at: null, campaigns: [{ id: "c3", archived_at: "2026-01-01" }, { id: "c4", archived_at: null }] },
    { id: "w3", archived_at: null, campaigns: [] },
  ];

  it("uses the world and campaign in the path", () => {
    expect(shellContext(worlds, { pathname: "/w/w1/c/c2/story" })).toEqual({ worldId: "w1", campaignId: "c2" });
  });

  it("picks the world's first open campaign when none is chosen, so campaign tabs lead somewhere", () => {
    expect(shellContext(worlds, { pathname: "/w/w1/lore" })).toEqual({ worldId: "w1", campaignId: "c1" });
    expect(shellContext(worlds, { pathname: "/w/w2" })).toEqual({ worldId: "w2", campaignId: "c4" });
  });

  it("prefers ?campaign= and then the last campaign picked in that world", () => {
    expect(shellContext(worlds, { pathname: "/w/w1/build/travel", query: "c2" }).campaignId).toBe("c2");
    expect(shellContext(worlds, { pathname: "/w/w1/lore", lastCampaign: "c2" }).campaignId).toBe("c2");
    expect(shellContext(worlds, { pathname: "/w/w1/lore", lastCampaign: "c4" }).campaignId).toBe("c1");
  });

  it("keeps a world on the Library: last seen, then last opened, then the first", () => {
    expect(shellContext(worlds, { pathname: "/library", lastWorld: "w2", defaultWorld: "w1" }).worldId).toBe("w2");
    expect(shellContext(worlds, { pathname: "/library", defaultWorld: "w2" }).worldId).toBe("w2");
    expect(shellContext(worlds, { pathname: "/library" }).worldId).toBe("w1");
  });

  it("leaves the campaign empty when the world has none", () => {
    expect(shellContext(worlds, { pathname: "/w/w3/lore" })).toEqual({ worldId: "w3", campaignId: undefined });
    expect(shellContext([], { pathname: "/library" })).toEqual({});
  });
});
