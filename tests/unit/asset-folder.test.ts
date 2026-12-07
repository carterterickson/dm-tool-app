import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { copyKey, fileType, guessUse, pathTags, planImport, readVtt } from "@/features/assets/folder";
import { imageDims } from "@/lib/image-dims";

// An AtaraxianBear-style pack: the same map gridded and gridless, day and night, two sizes.
const PACK = [
  ["AtaraxianBear/Forest Maps/Ancient Ruins/Ancient_Ruins_Gridless_Day_30x20.jpg", 9e6],
  ["AtaraxianBear/Forest Maps/Ancient Ruins/Ancient_Ruins_Gridded_Day_30x20.jpg", 9e6],
  ["AtaraxianBear/Forest Maps/Ancient Ruins/Ancient_Ruins_Gridless_Night_30x20.jpg", 8e6],
  ["AtaraxianBear/Forest Maps/Ancient Ruins/Ancient_Ruins_Gridded_Night_30x20.jpg", 8e6],
  ["AtaraxianBear/Forest Maps/Bandit Camp/Bandit_Camp_Gridless_70ppi.png", 4e6],
  ["AtaraxianBear/Forest Maps/Bandit Camp/Bandit_Camp_Gridless_140ppi.png", 14e6],
  ["AtaraxianBear/Forest Maps/Bandit Camp/Bandit_Camp.wonderdraft_map", 2e6],
  ["AtaraxianBear/Tokens/Bandit_Archer.png", 2e5],
] as const;
const files = PACK.map(([path, size]) => ({ path, size, type: path.endsWith(".png") ? "image/png" : path.endsWith(".jpg") ? "image/jpeg" : "" }));

describe("folder import plan", () => {
  it("tags from folders and the file name", () => {
    expect(pathTags(PACK[0][0])).toEqual(expect.arrayContaining(["ataraxianbear", "forest", "ancient", "ruins", "gridless", "day", "30x20"]));
  });

  it("groups copies of one map", () => {
    expect(copyKey(PACK[0][0])).toBe(copyKey(PACK[3][0]));
    expect(copyKey(PACK[0][0])).not.toBe(copyKey(PACK[4][0]));
  });

  it("keeps gridless copies, the biggest size, and explains every skip", () => {
    const plan = planImport(files);
    const kept = plan.filter((r) => !r.skip).map((r) => r.path.split("/").pop());
    expect(kept).toEqual(["Ancient_Ruins_Gridless_Day_30x20.jpg", "Ancient_Ruins_Gridless_Night_30x20.jpg", "Bandit_Camp_Gridless_140ppi.png", "Bandit_Archer.png"]);
    expect(plan.find((r) => r.path.endsWith(".wonderdraft_map"))?.skip).toMatch(/export a PNG/);
  });

  it("guesses what each file is for", () => {
    expect(guessUse(PACK[0][0], "image/jpeg")).toBe("map");
    expect(guessUse(PACK[7][0], "image/png")).toBe("token");
    expect(guessUse("Music/Tavern_Loop.mp3", "audio/mpeg")).toBe("music");
    expect(guessUse("Art/Queen.png", "image/png")).toBe("picture");
    expect(guessUse("Art/Queen.png", "image/png", "map")).toBe("map");
  });

  it("reads a Dungeondraft export", () => {
    expect(readVtt({ resolution: { pixels_per_grid: 256, map_size: { x: 20, y: 15 } }, image: "data:image/png;base64,AAAA" })).toEqual({ image: "AAAA", pxPerCell: 256, cols: 20, rows: 15 });
    expect(readVtt({ hello: 1 })).toBeNull();
  });
});

describe("svg and image sizes", () => {
  it("imports SVG files", () => {
    const rows = planImport([{ path: "Maps/Vector_Keep.svg", size: 2000, type: "" }]);
    expect(rows[0].supported).toBe(true);
    expect(fileType("Maps/Vector_Keep.svg", "")).toBe("image/svg+xml");
  });
  it("reads width and height from PNG, GIF, WebP and JPEG headers", () => {
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAYAAACddGYaAAAAEklEQVR42mP8z8DAwMDAwMAAAA4IAQGOXb8NAAAAAElFTkSuQmCC", "base64");
    expect(imageDims(png)).toEqual({ width: 3, height: 2 });
    const gif = Buffer.from("R0lGODlhBQAHAIAAAP///wAAACH5BAEAAAAALAAAAAAFAAcAAAIFhI+py+0FADs=", "base64");
    expect(imageDims(gif)).toEqual({ width: 5, height: 7 });
    const jpg = readFileSync("tests/fixtures/dims-12x9.jpg");
    expect(imageDims(jpg)).toEqual({ width: 12, height: 9 });
    const webp = readFileSync("tests/fixtures/dims-10x6.webp");
    expect(imageDims(webp)).toEqual({ width: 10, height: 6 });
    expect(imageDims(Buffer.from("not an image at all, just some text here"))).toBeNull();
  });
});
