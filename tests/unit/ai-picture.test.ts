import { describe, expect, it } from "vitest";
import { AI_FEATURES, dayStart, defaultShape, PICTURE_SHAPES, pictureBody, pictureFromReply, picturePrompt } from "@/features/ai/config";

describe("AI pictures", () => {
  it("wraps the DM's words in the painted fantasy style", () => {
    const p = picturePrompt("  an old dwarf   blacksmith ");
    expect(p).toContain("an old dwarf blacksmith");
    expect(p).toMatch(/^Painted fantasy illustration of/);
    expect(picturePrompt("x".repeat(1000))).not.toContain("x".repeat(301));
    expect(picturePrompt("x".repeat(1000), "scene").length).toBeLessThan(2048);
  });
  it("sends only the fields Cloudflare accepts for FLUX schnell", () => {
    expect(Object.keys(pictureBody("a swamp hag")).sort()).toEqual(["prompt", "steps"]);
    expect(pictureBody("a swamp hag").steps).toBeLessThanOrEqual(8);
  });
  it("frames the picture by shape", () => {
    expect(Object.keys(PICTURE_SHAPES)).toEqual(["portrait", "body", "scene"]);
    expect(picturePrompt("a dwarf", "portrait")).toMatch(/close-up portrait/);
    expect(picturePrompt("a dwarf", "body")).toMatch(/full-body figure/);
    expect(picturePrompt("the harbor at dusk", "scene")).toMatch(/wide establishing shot/);
    expect(picturePrompt("the harbor at dusk", "scene")).toMatch(/environment art/);
    expect(Object.keys(pictureBody("x", "scene")).sort()).toEqual(["prompt", "steps"]);
  });
  it("starts lore banners as a scene for places and a portrait for people", () => {
    expect(defaultShape("location")).toBe("scene");
    expect(defaultShape("faction")).toBe("scene");
    expect(defaultShape("npc")).toBe("portrait");
    expect(defaultShape("creature")).toBe("body");
  });
  it("reads the image from Cloudflare's REST and Worker reply shapes", () => {
    const img = "A".repeat(200);
    expect(pictureFromReply({ result: { image: img }, success: true })).toBe(img);
    expect(pictureFromReply({ image: img })).toBe(img);
    expect(pictureFromReply({ result: {} })).toBeNull();
    expect(pictureFromReply({ result: { image: "<script>" } })).toBeNull();
    expect(pictureFromReply(null)).toBeNull();
  });
  it("can be switched off on the AI page and resets daily", () => {
    expect(AI_FEATURES.picture).toMatch(/Pictures/);
    expect(dayStart(new Date("2026-12-06T21:30:00Z"))).toBe("2026-12-06T00:00:00.000Z");
  });
});
