import { describe, expect, it } from "vitest";
import { LORE_SHELVES } from "@/features/lore/shelves";
import { LORE_TYPES } from "@/features/lore/registry";
import { areaFor, currentSub, navItems, HEAD_AREAS, PHONE_MAIN, sessionTargets, subNav } from "@/features/shell/nav";

// Sidebar B from the flows workshop (Dec 6): Campaign in play order, World = find / make / media, then Tools.

describe("areas", () => {
  it("groups the rail as sidebar B", () => {
    const items = navItems("w1", "c1");
    const by = (g: string) => items.filter((i) => i.group === g).map((i) => i.label);
    expect(by("campaign")).toEqual(["Home", "Prep", "Run", "After", "Story"]);
    expect(by("world")).toEqual(["Wiki", "Workshop", "Maps", "Assets"]);
    expect(by("tools")).toEqual(["Inbox", "Players", "Settings"]);
    expect(PHONE_MAIN).toEqual(["home", "prep", "run", "lore"]);
  });

  it("sends campaign areas to the world overview until a campaign is picked", () => {
    const items = navItems("w1");
    expect(items.find((i) => i.key === "home")?.href).toBe("/w/w1");
    expect(items.find((i) => i.key === "prep")).toMatchObject({ href: "/w/w1", needsCampaign: true });
    expect(navItems("w1", "c1").find((i) => i.key === "prep")?.href).toBe("/w/w1/c/c1/prep");
  });

  it("opens the world's first campaign off campaign pages when one exists (first-time review, choice 2 A)", () => {
    const items = navItems("w1", undefined, undefined, "c9");
    expect(items.find((i) => i.key === "prep")).toMatchObject({ href: "/w/w1/c/c9/prep" });
    expect(items.find((i) => i.key === "prep")?.needsCampaign).toBeUndefined();
    expect(items.find((i) => i.key === "home")?.href).toBe("/w/w1");
  });

  it("drops Campaign start from Home's pages once a session is played (fix 14)", () => {
    expect(subNav("home", "w1", "c1").map((s) => s.label)).toContain("Campaign start");
    expect(subNav("home", "w1", "c1", undefined, true).map((s) => s.label)).not.toContain("Campaign start");
  });
});

describe("every old page keeps a home in sidebar B", () => {
  it("lights the right area for pages that moved", () => {
    expect(areaFor("/w/w1/c/c1/world")).toBe("story");
    expect(areaFor("/w/w1/c/c1/world/trackers")).toBe("story");
    expect(areaFor("/w/w1/c/c1/remember")).toBe("remember");
    expect(areaFor("/w/w1/inbox")).toBe("inbox");
    expect(areaFor("/w/w1/build")).toBe("workshop");
    expect(areaFor("/w/w1/build/calendar")).toBe("workshop");
    expect(areaFor("/w/w1/build/systems")).toBe("settings");
    expect(areaFor("/library")).toBe("lore");
    expect(areaFor("/library/e/abc")).toBe("lore");
    expect(areaFor("/library/monsters")).toBe("workshop");
    expect(areaFor("/library/import")).toBe("assets");
    expect(areaFor("/library/import/auto")).toBe("assets");
    expect(areaFor("/library/queue")).toBe("assets");
    expect(areaFor("/w/w1/lore/abc")).toBe("lore");
  });
});

describe("rail sub-pages", () => {
  it("lists Lore's shelves and marks the one you're on, from ?shelf= or a ?type= inside it", () => {
    const subs = subNav("lore", "w1");
    expect(subs.map((s) => s.label)).toEqual(expect.arrayContaining(["All entries", "People & cultures", "Factions & orgs", "Possible duplicates", "Books and rules"]));
    expect(currentSub(subs, "/w/w1/lore/duplicates", "")).toBe("/w/w1/lore/duplicates");
    expect(currentSub(subs, "/w/w1/lore", "shelf=groups")).toBe("/w/w1/lore?shelf=groups");
    expect(currentSub(subs, "/w/w1/lore", "type=npc&tag=x")).toBe("/w/w1/lore?shelf=people");
    expect(currentSub(subs, "/w/w1/lore", "")).toBe("/w/w1/lore");
    expect(currentSub(subs, "/w/w1/lore/abc", "")).toBeUndefined();
  });

  it("lights Factions and clocks on its page, though its link jumps to a spot on it (note #294)", () => {
    const subs = subNav("story", "w1", "c1");
    expect(currentSub(subs, "/w/w1/c/c1/world/trackers", "")).toBe("/w/w1/c/c1/world/trackers#factions-h");
    expect(currentSub(subs, "/w/w1/c/c1/world", "")).toBe("/w/w1/c/c1/world");
  });

  it("puts every Lore type on exactly one shelf", () => {
    const placed = LORE_SHELVES.flatMap((s) => s.types);
    expect([...placed].sort()).toEqual(LORE_TYPES.map((t) => t.key).sort());
  });

  it("campaign areas list nothing without a campaign", () => {
    expect(subNav("remember", "w1")).toEqual([]);
    expect(subNav("remember", "w1", "c1")[1]).toMatchObject({ label: "Story so far", href: "/w/w1/c/c1/chronicle" });
    expect(subNav("prep", "w1", "c1")[0]).toEqual({ label: "Next session", href: "/w/w1/c/c1/prep" });
    // Carter's reviews #199/#200: Character Arcs and the faction tracker sit in the rail.
    expect(subNav("story", "w1", "c1")).toContainEqual(expect.objectContaining({ label: "Character arcs", href: "/w/w1/c/c1/story/characters" }));
    expect(subNav("story", "w1", "c1")).toContainEqual(expect.objectContaining({ label: "Factions and clocks", href: "/w/w1/c/c1/world/trackers#factions-h" }));
    expect(subNav("story", "w1")).toEqual([]);
  });
});

// Note #201 (Dec 4): Run and Prep link straight to the session, so a tap is one server trip, not a redirect page first.
describe("Run and Prep go straight to the session", () => {
  const s = (id: string, number: number, status: string) => ({ id, number, status });
  it("picks the live session for Run, else the next unplayed, else the latest; Prep the next unplayed", () => {
    expect(sessionTargets([s("a", 1, "played"), s("b", 2, "prepped"), s("c", 3, "planned")])).toEqual({ run: "b", prep: "b" });
    expect(sessionTargets([s("a", 1, "played"), s("b", 2, "live"), s("c", 3, "planned")])).toEqual({ run: "b", prep: "b" });
    expect(sessionTargets([s("b", 2, "played"), s("a", 1, "played")])).toEqual({ run: "b", prep: undefined });
    expect(sessionTargets([])).toEqual({});
  });
  it("uses the session links when it knows them, and the redirect pages when it doesn't", () => {
    const href = (k: string, t?: { run?: string; prep?: string }) => navItems("w1", "c1", t).find((i) => i.key === k)?.href;
    expect(href("run", { run: "s9" })).toBe("/w/w1/c/c1/s/s9/run");
    expect(href("prep", { prep: "s9" })).toBe("/w/w1/c/c1/s/s9");
    expect(href("run")).toBe("/w/w1/c/c1/run");
    expect(href("prep")).toBe("/w/w1/c/c1/prep");
    expect(subNav("prep", "w1", "c1", { prep: "s9" })[0]).toEqual({ label: "Next session", href: "/w/w1/c/c1/s/s9" });
  });
});

describe("area title blocks (first-time review, choices 4 and 6 A)", () => {
  it("every page of a headed area has a one-line purpose", () => {
    for (const a of HEAD_AREAS) for (const s of subNav(a, "w1", "c1")) expect(s.hint, `${a}: ${s.label}`).toBeTruthy();
  });
});
