// Turns a design into what the map tools use: a picture, a grid, rooms and DM marks. Pure except
// for drawing, so the dev preview and the live app share it.

import { fitWithin } from "@/features/assets/files";
import type { Drawing, FogArea } from "../state";
import { edgesOf, gridFor, imageSize, rooms, type BuildDoc } from "./doc";
import { renderBuild } from "./render";

/** Pixels per cell for the saved picture: sharp on a 4K TV, never past the 6,000 px cap. */
export function savePx(doc: BuildDoc): number {
  const one = imageSize(doc, 100);
  return Math.max(40, Math.min(140, Math.floor((6000 / Math.max(one.width, one.height)) * 100)));
}

/** Rooms become one-click fog areas; secret areas say so. */
export function fogAreas(doc: BuildDoc, px: number): FogArea[] {
  let n = 0;
  return rooms(doc, px)
    .filter((r) => r.outline.length >= 3)
    .map((r, i) => ({ id: `b-room-${i}`, label: r.secret ? "Secret area" : `Room ${++n}`, points: r.outline.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })) }));
}

/** DM-only marks on the map page: secret doors, traps and notes. Players never see these. */
export function dmDrawings(doc: BuildDoc, px: number): (Drawing & { kind: "text"; dmOnly: true })[] {
  const out: (Drawing & { kind: "text"; dmOnly: true })[] = [];
  edgesOf(doc, px)
    .filter((e) => e.kind === "secret")
    .forEach((e, i) => out.push({ id: `b-sd-${i}`, kind: "text", at: { x: Math.round((e.a.x + e.b.x) / 2), y: Math.round((e.a.y + e.b.y) / 2) }, text: "S", color: "#7c4dcc", size: Math.round(px * 0.45), dmOnly: true }));
  doc.marks.forEach((m, i) => out.push({ id: `b-mk-${i}`, kind: "text", at: { x: Math.round(m.x * px), y: Math.round(m.y * px) }, text: (m.kind === "trap" ? "✕ " : "• ") + (m.text || (m.kind === "trap" ? "Trap" : "Note")), color: m.kind === "trap" ? "#d33" : "#2f6fd1", size: Math.round(px * 0.32), dmOnly: true }));
  return out;
}

export type Rendered = { blob: Blob; thumb: Blob; width: number; height: number; px: number };

/** The players' picture (no DM layer, no grid lines: the map tools draw those) and a thumbnail. */
export async function renderForSave(doc: BuildDoc): Promise<Rendered> {
  const px = savePx(doc);
  const { width, height } = imageSize(doc, px);
  const c = new OffscreenCanvas(width, height);
  renderBuild(c.getContext("2d")!, doc, { px });
  const blob = await c.convertToBlob({ type: "image/webp", quality: 0.88 });
  const t = fitWithin(width, height, 360);
  const tc = new OffscreenCanvas(t.width, t.height);
  tc.getContext("2d")!.drawImage(c, 0, 0, t.width, t.height);
  const thumb = await tc.convertToBlob({ type: "image/webp", quality: 0.8 });
  return { blob, thumb, width, height, px };
}

/** The editable design, kept in Storage beside the picture as a tiny SVG (the bucket takes images only). */
export function designFile(doc: BuildDoc): Blob {
  const json = JSON.stringify(doc).replace(/</g, "\\u003c").replace(/&/g, "\\u0026");
  return new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><metadata>${json}</metadata></svg>`], { type: "image/svg+xml" });
}

export function readDesignFile(text: string): unknown {
  const m = text.match(/<metadata>([\s\S]*)<\/metadata>/);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

export const designPath = (worldId: string, mapId: string) => `${worldId}/builds/${mapId}.svg`;

export function saveInput(doc: BuildDoc, worldId: string, mapId: string, isNew: boolean, r: Rendered, paths: { path: string; thumbPath: string }, prevLayout?: { px: number; shape: BuildDoc["shape"] }) {
  return {
    worldId,
    prevLayout,
    mapId,
    isNew,
    name: doc.name.trim() || "Map",
    template: doc.template,
    ...paths,
    bytes: r.blob.size + r.thumb.size,
    width: r.width,
    height: r.height,
    grid: gridFor(doc, r.px) as unknown as Record<string, unknown>,
    areas: fogAreas(doc, r.px),
    drawings: dmDrawings(doc, r.px),
  };
}

