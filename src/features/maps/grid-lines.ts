// Grid lines in three looks (dnd-map-builder's open choice): faint lines, etched lines that look
// carved into the floor, or only the corners. Used by built maps and by the TV frame.

import { hexCenter, type Grid } from "./geometry";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type LineStyle = "faint" | "etched" | "corners";

/** Every cell edge as a segment, covering a width × height image. */
export function gridSegments(g: Grid, width: number, height: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  if (g.type === "square") {
    for (let x = ((g.offsetX % g.size) + g.size) % g.size; x <= width + 0.5; x += g.size)
      for (let y = ((g.offsetY % g.size) + g.size) % g.size - g.size; y < height; y += g.size) out.push([x, y, x, y + g.size]);
    for (let y = ((g.offsetY % g.size) + g.size) % g.size; y <= height + 0.5; y += g.size)
      for (let x = ((g.offsetX % g.size) + g.size) % g.size - g.size; x < width; x += g.size) out.push([x, y, x + g.size, y]);
    return out;
  }
  if (g.type !== "hex") return out;
  const R = g.size / Math.sqrt(3);
  const rows = Math.ceil(height / (1.5 * R)) + 2;
  for (let r = -1; r < rows; r++) {
    const shift = Math.floor(r / 2);
    for (let q = -1 - shift; q < Math.ceil(width / g.size) + 1 - shift; q++) {
      const c = hexCenter(g, q, r);
      if (c.x < -g.size || c.y < -2 * R || c.x > width + g.size || c.y > height + 2 * R) continue;
      // Three edges per hex (E, SE, SW) cover every shared edge once; add the rest on the borders.
      for (let i = 0; i < 6; i++) {
        if (i >= 3 && c.x > g.size && c.y > 2 * R) continue;
        const a1 = (Math.PI / 180) * (60 * i - 30);
        const a2 = (Math.PI / 180) * (60 * i + 30);
        out.push([c.x + R * Math.cos(a1), c.y + R * Math.sin(a1), c.x + R * Math.cos(a2), c.y + R * Math.sin(a2)]);
      }
    }
  }
  return out;
}

export function strokeGrid(ctx: Ctx, g: Grid, width: number, height: number, style: LineStyle = "faint") {
  if (g.type === "none") return;
  const segs = gridSegments(g, width, height);
  const lw = Math.max(1, g.size / 50);
  ctx.save();
  ctx.lineCap = "round";
  const path = (frac: number) => {
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segs) {
      if (frac >= 1) {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        continue;
      }
      const dx = (x2 - x1) * frac;
      const dy = (y2 - y1) * frac;
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + dx, y1 + dy);
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - dx, y2 - dy);
    }
  };
  if (style === "etched") {
    // A dark groove with a light lip under it, like a line cut into stone.
    path(1);
    ctx.translate(lw * 0.8, lw * 0.8);
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = lw;
    ctx.stroke();
    ctx.translate(-lw * 0.8, -lw * 0.8);
    path(1);
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = lw * 1.2;
    ctx.stroke();
  } else if (style === "corners") {
    path(0.22);
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.lineWidth = lw * 1.6;
    ctx.stroke();
  } else {
    path(1);
    ctx.strokeStyle = "rgba(0,0,0,0.28)";
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  ctx.restore();
}
