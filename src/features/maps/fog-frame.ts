"use client";

// Bakes fog (and the grid) into a player-safe image in the DM's browser, so the TV never
// receives unrevealed map pixels (ADR 0008).

import { fitWithin } from "@/features/assets/files";
import { hexGridPath, type Grid } from "./geometry";
import type { FogOp, MapState } from "./state";

/** TVs top out at 4K; 3000 px keeps fog updates fast. */
const TV_EDGE = 3000;

function tracePath(ctx: CanvasRenderingContext2D, op: FogOp) {
  ctx.beginPath();
  if (op.kind === "poly") {
    op.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
    return;
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = op.radius * 2;
  if (op.points.length === 1) {
    ctx.arc(op.points[0].x, op.points[0].y, op.radius, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  op.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
}

export function drawGrid(ctx: CanvasRenderingContext2D, g: Grid, width: number, height: number) {
  if (g.type === "hex") {
    ctx.save();
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = Math.max(1, g.size / 50);
    ctx.stroke(new Path2D(hexGridPath(g, width, height)));
    ctx.restore();
    return;
  }
  if (g.type !== "square") return;
  ctx.save();
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = Math.max(1, g.size / 50);
  ctx.beginPath();
  for (let x = g.offsetX % g.size; x <= width; x += g.size) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = g.offsetY % g.size; y <= height; y += g.size) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
  ctx.restore();
}

export async function renderFogFrame(
  img: CanvasImageSource,
  size: { width: number; height: number },
  fog: MapState["fog"],
  grid: Grid,
  showGrid: boolean,
): Promise<{ blob: Blob; width: number; height: number }> {
  const out = fitWithin(size.width, size.height, TV_EDGE);
  const scale = out.width / size.width;
  const canvas = document.createElement("canvas");
  canvas.width = out.width;
  canvas.height = out.height;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, size.width, size.height);
  if (showGrid) drawGrid(ctx, grid, size.width, size.height);

  if (fog.enabled) {
    const fc = document.createElement("canvas");
    fc.width = out.width;
    fc.height = out.height;
    const f = fc.getContext("2d")!;
    f.scale(scale, scale);
    f.fillStyle = "#000";
    f.strokeStyle = "#000";
    f.fillRect(0, 0, size.width, size.height);
    for (const op of fog.ops) {
      f.globalCompositeOperation = op.op === "reveal" ? "destination-out" : "source-over";
      tracePath(f, op);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(fc, 0, 0);
  }

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not render the TV frame"))), "image/webp", 0.85),
  );
  return { blob, width: size.width, height: size.height };
}
