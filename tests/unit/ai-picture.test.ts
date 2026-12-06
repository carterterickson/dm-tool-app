import { describe, expect, it } from "vitest";
import { AI_FEATURES, dayStart, pictureBody, pictureFromReply, picturePrompt } from "@/features/ai/config";

describe("AI pictures", () => {
  it("wraps the DM's words in the painted fantasy style", () => {
    const p = picturePrompt("  an old dwarf   blacksmith ");
    expect(p).toContain("an old dwarf blacksmith");
    expect(p).toMatch(/^Painted fantasy illustration of/);
    expect(picturePrompt("x".repeat(1000)).length).toBeLessThan(500);
  });
  it("sends only the fields Cloudflare accepts for FLUX schnell", () => {
    expect(Object.keys(pictureBody("a swamp hag")).sort()).toEqual(["prompt", "steps"]);
    expect(pictureBody("a swamp hag").steps).toBeLessThanOrEqual(8);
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
