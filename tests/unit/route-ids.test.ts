import { describe, expect, it } from "vitest";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { ID_AFTER, NOT_AN_ID, badIdInPath } from "@/lib/route-ids";

const W = "11111111-1111-4111-8111-111111111111";
const C = "22222222-2222-4222-8222-222222222222";

describe("badIdInPath", () => {
  it.each([
    "/worlds", "/library", "/play", `/w/${W}`, `/w/${W}/lore`, `/w/${W}/lore/new`, `/w/${W}/lore/duplicates`, `/w/${W}/lore/graph`, `/w/${W}/lore/merge/${C}/${W}`, `/w/${W}/lore/${C}/edit`,
    `/w/${W}/c/${C}`, `/w/${W}/c/${C}/s/${C}/run`, `/w/${W}/build/peoples`, `/w/${W}/maps`, `/w/${W}/c/${C}/players/view/${C}`,
    `/play/${C}`, `/play/${C}/wiki`, `/play/${C}/wiki/${C}`, `/library/e/${C}`, "/library/import/auto", "/join/abc123",
  ])("lets %s through", (p) => expect(badIdInPath(p)).toBe(false));

  it.each([
    "/w/undefined", `/w/${W}/c/null`, `/w/${W}/c/${C}/s/abc/recap`, `/w/${W}/lore/${W.slice(0, 20)}`,
    `/w/${W}/maps/x`, "/play/not-an-id", "/w/%", `/w/${W}/c/%E0%A4%A`, `/play/${C}/wiki/oops`, "/library/e/123",
  ])("flags %s", (p) => expect(badIdInPath(p)).toBe(true));
});

/** Every fixed page folder that sits beside an [id] folder, e.g. lore/duplicates beside lore/[entityId]. */
function fixedPagesBesideIds(dir: string, out: string[] = []): string[] {
  const kids = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory());
  const name = dir.split("/").pop() ?? "";
  if (ID_AFTER.has(name) && kids.some((k) => k.name.startsWith("["))) {
    for (const k of kids) if (!k.name.startsWith("[") && !k.name.startsWith("(")) out.push(`${name}/${k.name}`);
  }
  for (const k of kids) fixedPagesBesideIds(join(dir, k.name), out);
  return out;
}

describe("fixed pages next to id routes", () => {
  it("are all let through by the proxy", () => {
    const pages = fixedPagesBesideIds(join(process.cwd(), "src/app")).filter((p) => !p.startsWith("dev/"));
    expect(pages.length).toBeGreaterThan(0);
    expect(pages.filter((p) => !NOT_AN_ID.has(p.split("/")[1]))).toEqual([]);
  });
});
