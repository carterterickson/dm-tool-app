import { describe, expect, it } from "vitest";
import { AI_FEATURES, dayStart, defaultShape, imageMime, imageSize, PICTURE_SHAPES, pictureBody, pictureCostUsd, pictureFromReply, pictureModel, picturePrompt, pictureSize } from "@/features/ai/config";

describe("AI pictures", () => {
  it("wraps the DM's words in the painted fantasy style", () => {
    const p = picturePrompt("  an old dwarf   blacksmith ");
    expect(p).toContain("an old dwarf blacksmith");
    expect(p).toMatch(/^Painted fantasy illustration of/);
    expect(picturePrompt("x".repeat(1000))).not.toContain("x".repeat(301));
    expect(picturePrompt("x".repeat(1000), "scene").length).toBeLessThan(2048);
  });
  it("sends only the fields Cloudflare accepts for FLUX.1 schnell", () => {
    expect(Object.keys(pictureBody("a swamp hag", "portrait", "flux-1-schnell")).sort()).toEqual(["prompt", "steps"]);
    expect(pictureBody("a swamp hag", "portrait", "flux-1-schnell").steps).toBeLessThanOrEqual(8);
    expect(Object.keys(pictureBody("x", "scene", "flux-1-schnell")).sort()).toEqual(["prompt", "steps"]);
  });
  it("uses FLUX.2 klein by default and paints a wide scene wide (the banner crop fix)", () => {
    expect(pictureModel(undefined)).toBe("flux-2-klein-4b");
    expect(pictureModel("flux-1-schnell")).toBe("flux-1-schnell");
    expect(pictureModel("nonsense")).toBe("flux-2-klein-4b");
    expect(pictureBody("the harbor", "scene")).toMatchObject({ width: 1920, height: 640 });
    expect(Object.keys(pictureBody("the harbor", "scene")).sort()).toEqual(["height", "prompt", "width"]);
    expect(pictureBody("a dwarf", "portrait")).toMatchObject({ width: 1024, height: 1024 });
    // FLUX.2 klein limits: 256-1920 each side.
    for (const shape of Object.keys(PICTURE_SHAPES) as (keyof typeof PICTURE_SHAPES)[]) {
      const { width, height } = pictureSize(shape);
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(256);
      expect(Math.max(width, height)).toBeLessThanOrEqual(1920);
    }
    expect(pictureSize("scene", "flux-1-schnell")).toEqual({ width: 1024, height: 1024 });
  });
  it("prices a picture from Cloudflare's Neuron rates", () => {
    // 4 output tiles x 26.05 Neurons x $0.011 per 1,000.
    expect(pictureCostUsd("portrait")).toBeCloseTo(0.001146, 6);
    expect(pictureCostUsd("scene")).toBeCloseTo(0.002292, 6);
    expect(pictureCostUsd("portrait", "flux-1-schnell")).toBeCloseTo(0.000634, 6);
  });
  it("frames the picture by shape", () => {
    expect(Object.keys(PICTURE_SHAPES)).toEqual(["portrait", "body", "scene", "map"]);
    expect(picturePrompt("a flooded crypt", "map")).toMatch(/top-down orthographic/);
    expect(picturePrompt("a dwarf", "portrait", "Grim and quiet. Lots of fog")).toContain("mood: Grim and quiet");
    expect(picturePrompt("a dwarf", "portrait")).toMatch(/close-up portrait/);
    expect(picturePrompt("a dwarf", "body")).toMatch(/full-body figure/);
    expect(picturePrompt("the harbor at dusk", "scene")).toMatch(/wide establishing shot/);
    expect(picturePrompt("the harbor at dusk", "scene")).toMatch(/environment art/);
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

describe("auto-saved AI pictures", () => {
  it("reads a JPEG's size from its frame header", async () => {
    const { jpegSize } = await import("@/features/ai/config");
    // SOI, APP0 (len 16), SOF0 with height 768, width 1024.
    const app0 = [0xff, 0xe0, 0x00, 0x10, ...new Array(14).fill(0)];
    const sof = [0xff, 0xc0, 0x00, 0x11, 0x08, 0x03, 0x00, 0x04, 0x00, 0x03];
    expect(jpegSize(new Uint8Array([0xff, 0xd8, ...app0, ...sof, 0, 0, 0, 0]))).toEqual({ width: 1024, height: 768 });
    expect(jpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
  });

  it("tells PNG from JPEG and reads a PNG's size", () => {
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(png.buffer).setUint32(16, 1920);
    new DataView(png.buffer).setUint32(20, 768);
    expect(imageMime(png)).toBe("image/png");
    expect(imageSize(png)).toEqual({ width: 1920, height: 768 });
    expect(imageMime(new Uint8Array([0xff, 0xd8, 0xff]))).toBe("image/jpeg");
    expect(imageMime(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });

  it("names the asset after the words asked for", async () => {
    const { aiPictureName } = await import("@/features/ai/config");
    expect(aiPictureName("swamp hag")).toBe("Swamp hag (AI)");
    const long = aiPictureName("an old dwarf blacksmith with a burned beard standing in a smoky forge at night with sparks");
    expect(long.endsWith("… (AI)")).toBe(true);
    expect(long.length).toBeLessThan(70);
  });
});
