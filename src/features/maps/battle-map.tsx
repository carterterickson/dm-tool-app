"use client";

import { bloodLevel } from "./fight";
import { TokenBlood, TokenConditions, TokenLetter } from "./token-marks";
import { useWheelZoom } from "./use-wheel";
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { CombatState } from "@/features/combat/combat";
import { current } from "@/features/combat/combat";
import type { TvMarks } from "@/features/display/protocol";
import { distanceFeet, hexGridPath, snapBox, snapToken, templateShape, type Grid, type Pt, type Template } from "./geometry";
import { hpBand, newId, tokenColor, type Drawing, type FogOp, type FogShape, type MapAction, type MapState } from "./state";

export type Tool = "move" | "reveal-rect" | "reveal-poly" | "brush" | "measure" | "area" | "ping" | "grid" | "draw";
export type FogMode = "reveal" | "hide" | "room";
export type DrawSettings = { kind: "free" | "line" | "rect" | "circle" | "text"; color: string; text: string; dmOnly: boolean };
export type View = { x: number; y: number; w: number; h: number };

type Drag =
  | { kind: "pan"; start: Pt; view: View }
  | { kind: "token"; id: string; offset: Pt; at: Pt }
  | { kind: "rect"; a: Pt; b: Pt }
  | { kind: "brush"; points: Pt[] }
  | { kind: "measure"; a: Pt; b: Pt }
  | { kind: "grid"; a: Pt; b: Pt }
  | { kind: "draw"; points: Pt[] };

/**
 * The battle map canvas (F-08.03, F-08.04): image, square grid, tokens, fog, measuring,
 * spell areas and pings. SVG, so it stays crisp at any zoom and is testable by role/label.
 * The DM sees fog as a translucent veil; the TV gets a baked, opaque frame instead.
 */
export function BattleMap({
  image,
  grid,
  state,
  dispatch,
  tool,
  fogMode,
  draw,
  brushCells,
  template,
  combat,
  selected,
  onSelect,
  onPing,
  onGridFit,
  view,
  onView,
  tvBox,
  onMarks,
}: {
  /** The ruler and spell area as they change, for the TV (#515). */
  onMarks?: (m: TvMarks) => void;
  /** What a TV at true size shows: a dashed box centred on this view (#434). */
  tvBox?: { cx: number; cy: number; w: number; h: number };
  image: { src: string; width: number; height: number };
  grid: Grid;
  state: MapState;
  dispatch: (a: MapAction) => void;
  tool: Tool;
  fogMode: FogMode;
  draw: DrawSettings;
  brushCells: number;
  template: { shape: Template; feet: number };
  combat?: CombatState | null;
  selected?: string | null;
  onSelect: (id: string | null) => void;
  onPing: (p: Pt) => void;
  onGridFit: (a: Pt, b: Pt) => void;
  view: View;
  onView: (v: View) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  // Corners of a shape in progress; dropped when the tool changes.
  const [polyState, setPolyState] = useState<{ tool: Tool; points: Pt[] }>({ tool, points: [] });
  const poly = polyState.tool === tool ? polyState.points : [];
  const setPoly = (next: Pt[] | ((all: Pt[]) => Pt[])) =>
    setPolyState((s) => ({ tool, points: typeof next === "function" ? next(s.tool === tool ? s.points : []) : next }));
  const [hover, setHover] = useState<Pt | null>(null);
  const [area, setArea] = useState<{ a: Pt; b: Pt } | null>(null);
  // The last measurement stays up (here and on the TV) until the next click, Esc or another tool.
  const [ruler, setRuler] = useState<{ tool: Tool; a: Pt; b: Pt } | null>(null);
  // Another tool dismisses the last ruling for good, so coming back to Measure starts clean.
  const [rulerTool, setRulerTool] = useState(tool);
  if (rulerTool !== tool) {
    setRulerTool(tool);
    if (ruler) setRuler(null);
  }
  const [ripples, setRipples] = useState<{ id: string; p: Pt }[]>([]);
  const pointers = useRef(new Map<number, Pt>());
  const pinch = useRef<{ dist: number; view: View } | null>(null);
  const { width: W, height: H } = image;
  const active = combat ? current(combat)?.id : undefined;
  const byId = new Map((combat?.combatants ?? []).map((c) => [c.id, c]));

  const toMap = (clientX: number, clientY: number): Pt => {
    const el = svg.current;
    const m = el?.getScreenCTM();
    if (!el || !m) return { x: 0, y: 0 };
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };

  // Hold Space and drag to pan with any tool, like most drawing apps.
  const [spaceHeld, setSpaceHeld] = useState(false);
  const overMap = useRef(false);
  useEffect(() => {
    // Text boxes keep their spaces. A focused button (the tool just clicked) gives Space to the
    // map while the pointer is over it, so Space doesn't press that button again.
    const skip = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest?.("input, textarea, select, [contenteditable]")) return true;
      return !!t.closest?.("button, a, summary") && !overMap.current;
    };
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || skip(e)) return;
      e.preventDefault(); // no page scroll
      setSpaceHeld(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      setSpaceHeld(false);
      // Stop the keyup from clicking a focused button.
      if (overMap.current) e.preventDefault();
    };
    const off = () => setSpaceHeld(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", off);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", off);
    };
  }, []);

  // Esc cancels a shape in progress; Enter closes a polygon.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "Escape") {
        setPoly([]);
        setArea(null);
        setRuler(null);
      }
      if (e.key === "Enter" && poly.length >= 3) commitPoly();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function commitShape(points: Pt[]) {
    if (fogMode === "room") dispatch({ type: "area-add", area: { id: newId("a"), label: `Room ${state.areas.length + 1}`, points } });
    else dispatch({ type: "fog", op: { id: newId("f"), op: fogMode, kind: "poly", points } });
  }

  function commitPoly() {
    commitShape(poly);
    setPoly([]);
  }

  useWheelZoom(svg, (e) => zoomAt(toMap(e.clientX, e.clientY), e.deltaY > 0 ? 1.15 : 1 / 1.15));
  function zoomAt(p: Pt, factor: number) {
    const w = Math.min(W * 4, Math.max(grid.size * 4, view.w * factor));
    const h = (w / view.w) * view.h;
    onView({ x: p.x - ((p.x - view.x) * w) / view.w, y: p.y - ((p.y - view.y) * h) / view.h, w, h });
  }

  function down(e: RPointerEvent<SVGSVGElement>) {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), view };
      setDrag(null);
      return;
    }
    if (e.button === 1 || e.button === 2 || spaceHeld) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ kind: "pan", start: { x: e.clientX, y: e.clientY }, view });
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setRuler(null);
    const p = toMap(e.clientX, e.clientY);
    const tokenEl = (e.target as Element).closest("[data-token]");
    if (tool === "move" && tokenEl) {
      const id = tokenEl.getAttribute("data-token")!;
      const t = state.tokens.find((x) => x.id === id);
      if (t) {
        onSelect(id);
        setDrag({ kind: "token", id, offset: { x: p.x - t.x, y: p.y - t.y }, at: { x: t.x, y: t.y } });
      }
      return;
    }
    switch (tool) {
      case "move":
        onSelect(null);
        setDrag({ kind: "pan", start: { x: e.clientX, y: e.clientY }, view });
        break;
      case "reveal-rect":
        setDrag({ kind: "rect", a: p, b: p });
        break;
      case "brush":
        setDrag({ kind: "brush", points: [p] });
        break;
      case "draw":
        if (draw.kind === "text") {
          if (draw.text.trim()) dispatch({ type: "draw", drawing: { id: newId("d"), kind: "text", at: p, text: draw.text.trim(), color: draw.color, size: grid.size * 0.6, dmOnly: draw.dmOnly } });
        } else setDrag({ kind: "draw", points: [p, p] });
        break;
      case "measure":
        setDrag({ kind: "measure", a: p, b: p });
        break;
      case "grid":
        setDrag({ kind: "grid", a: p, b: p });
        break;
      case "area":
        setArea({ a: p, b: p });
        break;
      case "ping": {
        const id = newId("p");
        setRipples((r) => [...r, { id, p }]);
        setTimeout(() => setRipples((r) => r.filter((x) => x.id !== id)), 1300);
        onPing(p);
        break;
      }
      case "reveal-poly": {
        const first = poly[0];
        if (first && poly.length >= 3 && Math.hypot(p.x - first.x, p.y - first.y) < grid.size / 2) commitPoly();
        else setPoly((all) => [...all, p]);
        break;
      }
    }
  }

  function move(e: RPointerEvent<SVGSVGElement>) {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const v = pinch.current.view;
      const w = Math.min(W * 4, Math.max(grid.size * 4, (v.w * pinch.current.dist) / d));
      const h = (w / v.w) * v.h;
      onView({ x: v.x + (v.w - w) / 2, y: v.y + (v.h - h) / 2, w, h });
      return;
    }
    const p = toMap(e.clientX, e.clientY);
    setHover(p);
    if (area && e.buttons && tool === "area" && !spaceHeld) setArea({ ...area, b: p });
    if (!drag) return;
    switch (drag.kind) {
      case "pan": {
        const el = svg.current!;
        const scale = drag.view.w / el.clientWidth;
        onView({ ...drag.view, x: drag.view.x - (e.clientX - drag.start.x) * scale, y: drag.view.y - (e.clientY - drag.start.y) * scale });
        break;
      }
      case "token":
        setDrag({ ...drag, at: { x: p.x - drag.offset.x, y: p.y - drag.offset.y } });
        break;
      case "rect":
      case "measure":
      case "grid":
        setDrag({ ...drag, b: p });
        break;
      case "draw":
        if (draw.kind === "free") {
          const last = drag.points[drag.points.length - 1];
          if (Math.hypot(p.x - last.x, p.y - last.y) > grid.size / 10) setDrag({ ...drag, points: [...drag.points, p] });
        } else setDrag({ ...drag, points: [drag.points[0], p] });
        break;
      case "brush": {
        const last = drag.points[drag.points.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) > grid.size / 6) setDrag({ ...drag, points: [...drag.points, p] });
        break;
      }
    }
  }

  function up(e: RPointerEvent<SVGSVGElement>) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (!drag) return;
    const op = (shape: FogShape): FogOp => ({ id: newId("f"), op: fogMode === "hide" ? "hide" : "reveal", ...shape });
    switch (drag.kind) {
      case "token":
        dispatch({ type: "token-move", id: drag.id, to: drag.at, grid });
        break;
      case "rect":
        // On a grid a click reveals the one square or hex under it; without one, ignore stray clicks.
        if (grid.type !== "none" || (Math.abs(drag.a.x - drag.b.x) > 4 && Math.abs(drag.a.y - drag.b.y) > 4))
          commitShape(snapBox(grid, drag.a, drag.b));
        break;
      case "brush":
        dispatch({ type: "fog", op: op({ kind: "brush", points: drag.points, radius: (grid.size * brushCells) / 2 }) });
        break;
      case "grid":
        if (Math.abs(drag.a.x - drag.b.x) > 8) onGridFit(drag.a, drag.b);
        break;
      case "measure":
        if (Math.hypot(drag.b.x - drag.a.x, drag.b.y - drag.a.y) > 3) setRuler({ tool, a: drag.a, b: drag.b });
        break;
      case "draw": {
        const [a, b] = [drag.points[0], drag.points[drag.points.length - 1]];
        const base = { id: newId("d"), color: draw.color, dmOnly: draw.dmOnly };
        if (Math.hypot(b.x - a.x, b.y - a.y) < 3 && draw.kind !== "free") break;
        const d: Drawing =
          draw.kind === "free" || draw.kind === "line"
            ? { ...base, kind: draw.kind, points: draw.kind === "line" ? [a, b] : drag.points.slice(1) }
            : { ...base, kind: draw.kind === "circle" ? "circle" : "rect", a, b };
        dispatch({ type: "draw", drawing: d });
        break;
      }
    }
    setDrag(null);
  }

  const fogShape = (o: FogOp, fill: string) =>
    o.kind === "poly" ? (
      <polygon key={o.id} points={o.points.map((p) => `${p.x},${p.y}`).join(" ")} fill={fill} />
    ) : o.points.length === 1 ? (
      <circle key={o.id} cx={o.points[0].x} cy={o.points[0].y} r={o.radius} fill={fill} />
    ) : (
      <polyline key={o.id} points={o.points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke={fill} strokeWidth={o.radius * 2} strokeLinecap="round" strokeLinejoin="round" />
    );

  const sw = view.w / 600; // stroke width that looks ~1.5px on screen
  const measure = drag?.kind === "measure" ? drag : ruler?.tool === tool ? ruler : null;
  const tmpl = area ? templateShape(grid, template.shape, area.a, area.b, template.feet) : null;

  // Send rulings to the TV only when they change.
  const marksKey = JSON.stringify([measure && [measure.a, measure.b], tmpl]);
  const onMarksRef = useRef(onMarks);
  useEffect(() => {
    onMarksRef.current = onMarks;
  });
  useEffect(() => {
    const [m, t] = JSON.parse(marksKey) as [[Pt, Pt] | null, ReturnType<typeof templateShape> | null];
    onMarksRef.current?.({
      ...(m ? { measure: { a: m[0], b: m[1], feet: distanceFeet(grid, m[0], m[1]) } } : {}),
      ...(t ? { area: t } : {}),
    });
  }, [marksKey, grid]);

  return (
    <svg
      ref={svg}
      role="application"
      aria-label="Battle map"
      data-tool={tool}
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      className={`size-full touch-none select-none bg-[#0b0a09] ${drag?.kind === "pan" ? "cursor-grabbing" : tool === "move" || spaceHeld ? "cursor-grab" : "cursor-crosshair"}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerEnter={() => (overMap.current = true)}
      onPointerLeave={() => {
        overMap.current = false;
        setHover(null);
      }}
      onContextMenu={(e) => e.preventDefault()}
      onDoubleClick={() => tool === "reveal-poly" && poly.length >= 3 && commitPoly()}
    >
      <defs>
        {grid.type === "square" && (
          <pattern id="bm-grid" x={grid.offsetX} y={grid.offsetY} width={grid.size} height={grid.size} patternUnits="userSpaceOnUse">
            <path d={`M ${grid.size} 0 L 0 0 0 ${grid.size}`} fill="none" stroke="rgba(0,0,0,0.4)" strokeWidth={Math.max(1, grid.size / 50)} />
          </pattern>
        )}
        <mask id="bm-fog" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
          <rect width={W} height={H} fill="#fff" />
          {state.fog.ops.map((o) => fogShape(o, o.op === "reveal" ? "#000" : "#fff"))}
        </mask>
        {state.tokens.map((t) => (
          <clipPath key={t.id} id={`bm-clip-${t.id}`}>
            <circle r={(t.cells * grid.size) / 2 - 3} />
          </clipPath>
        ))}
      </defs>

      <image href={image.src} width={W} height={H} preserveAspectRatio="none" />
      {grid.type === "square" && <rect width={W} height={H} fill="url(#bm-grid)" pointerEvents="none" />}
      {grid.type === "hex" && <path d={hexGridPath(grid, W, H)} fill="none" stroke="rgba(0,0,0,0.4)" strokeWidth={Math.max(1, grid.size / 50)} pointerEvents="none" data-grid="hex" />}
      <g pointerEvents="none" aria-label="Drawings">
        {state.drawings.map((d) => (
          <DrawingShape key={d.id} d={d} sw={grid.size / 18} />
        ))}
      </g>

      {state.tokens.map((t) => {
        const at = drag?.kind === "token" && drag.id === t.id ? drag.at : t;
        const r = (t.cells * grid.size) / 2 - 3;
        const c = t.combatantId ? byId.get(t.combatantId) : undefined;
        const band = c ? hpBand(c.hp, c.hpMax) : undefined;
        const frac = c ? Math.max(0, Math.min(1, c.hp / c.hpMax)) : 1;
        const circ = 2 * Math.PI * (r + 4);
        return (
          <g
            key={t.id}
            data-token={t.id}
            role="img"
            aria-label={`Token ${t.name}${t.hidden ? " (hidden)" : ""}${c && c.id === active ? " (their turn)" : ""}`}
            transform={`translate(${at.x} ${at.y})`}
            opacity={t.hidden ? 0.5 : band === "down" ? 0.5 : 1}
            className={tool === "move" ? "cursor-move" : undefined}
          >
            {c && c.id === active && <circle r={r + 10} fill="none" stroke="#f2c14e" strokeWidth={5} className="animate-pulse" />}
            {selected === t.id && <circle r={r + 6} fill="none" stroke="#fff" strokeWidth={2} strokeDasharray="6 4" />}
            {c && <TokenBlood id={t.id} r={r} level={bloodLevel(c.hp, c.hpMax)} clip={`bm-clip-${t.id}`} layer="under" />}
            <circle r={r} fill={tokenColor(t)} stroke="#fff" strokeWidth={3} />
            {t.img ? (
              <image href={t.img} x={-r} y={-r} width={r * 2} height={r * 2} clipPath={`url(#bm-clip-${t.id})`} preserveAspectRatio="xMidYMid slice" />
            ) : (
              <text dy="0.35em" textAnchor="middle" fontSize={r * 0.8} fontWeight={600} fill="#fff" pointerEvents="none">
                {t.name.slice(0, 2)}
              </text>
            )}
            {c && <TokenBlood id={t.id} r={r} level={bloodLevel(c.hp, c.hpMax)} clip={`bm-clip-${t.id}`} />}
            {c && <TokenConditions r={r} names={c.conditions.map((x) => x.name)} />}
            {c && <TokenLetter r={r} name={t.name} />}
            {c && (
              <circle
                r={r + 4}
                fill="none"
                stroke={band === "bloodied" ? "#d9534f" : "#3fae6a"}
                strokeWidth={4}
                strokeDasharray={`${circ * frac} ${circ}`}
                transform="rotate(-90)"
                pointerEvents="none"
              />
            )}
            {t.hidden && (
              <text y={-r - 8} textAnchor="middle" fontSize={grid.size / 4} fill="#fff" pointerEvents="none">
                hidden
              </text>
            )}
          </g>
        );
      })}

      {state.fog.enabled && <rect width={W} height={H} fill="#0b0a09" opacity={0.6} mask="url(#bm-fog)" pointerEvents="none" data-fog="dm" />}
      <g pointerEvents="none" aria-label="Rooms">
        {state.areas.map((a) => {
          const top = a.points.reduce((m, p) => (p.y < m.y || (p.y === m.y && p.x < m.x) ? p : m), a.points[0]);
          return (
            <g key={a.id}>
              <polygon points={a.points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="#7fb8ff" strokeWidth={sw * 1.5} strokeDasharray={`${sw * 5} ${sw * 4}`} />
              <text x={top.x + sw * 6} y={top.y + sw * 18} fontSize={sw * 14} fill="#cfe4ff" stroke="#000" strokeWidth={sw * 3} paintOrder="stroke">
                {a.label}
              </text>
            </g>
          );
        })}
      </g>

      {/* In-progress shapes */}
      {drag?.kind === "draw" && draw.kind !== "text" && (
        <DrawingShape
          sw={grid.size / 18}
          d={
            draw.kind === "free" || draw.kind === "line"
              ? { id: "draft", kind: draw.kind, points: draw.kind === "line" ? [drag.points[0], drag.points[drag.points.length - 1]] : drag.points.slice(1), color: draw.color }
              : { id: "draft", kind: draw.kind, a: drag.points[0], b: drag.points[drag.points.length - 1], color: draw.color }
          }
        />
      )}
      {drag?.kind === "rect" && (
        <polygon data-box="draft" points={snapBox(grid, drag.a, drag.b).map((p) => `${p.x},${p.y}`).join(" ")} fill={fogMode === "reveal" ? "rgba(242,193,78,0.25)" : fogMode === "room" ? "rgba(127,184,255,0.2)" : "rgba(0,0,0,0.5)"} stroke={fogMode === "room" ? "#7fb8ff" : "#f2c14e"} strokeWidth={sw * 2} strokeDasharray={`${sw * 6} ${sw * 4}`} />
      )}
      {drag?.kind === "brush" && (
        <polyline points={drag.points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke={fogMode === "reveal" ? "rgba(242,193,78,0.35)" : "rgba(0,0,0,0.5)"} strokeWidth={grid.size * brushCells} strokeLinecap="round" strokeLinejoin="round" />
      )}
      {tool === "brush" && hover && !drag && <circle cx={hover.x} cy={hover.y} r={(grid.size * brushCells) / 2} fill="none" stroke="#f2c14e" strokeWidth={sw * 2} pointerEvents="none" />}
      {poly.length > 0 && (
        <>
          <polyline points={[...poly, ...(hover ? [hover] : [])].map((p) => `${p.x},${p.y}`).join(" ")} fill="rgba(242,193,78,0.2)" stroke="#f2c14e" strokeWidth={sw * 2} />
          {poly.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={sw * (i === 0 ? 7 : 4)} fill="#f2c14e" />
          ))}
        </>
      )}
      {measure && (
        <g pointerEvents="none">
          <line x1={measure.a.x} y1={measure.a.y} x2={measure.b.x} y2={measure.b.y} stroke="#f2c14e" strokeWidth={sw * 3} strokeDasharray={`${sw * 8} ${sw * 5}`} />
          <text x={measure.b.x + sw * 10} y={measure.b.y - sw * 10} fontSize={sw * 22} fontWeight={600} fill="#fff" stroke="#000" strokeWidth={sw * 4} paintOrder="stroke" role="status">
            {distanceFeet(grid, measure.a, measure.b)} ft
          </text>
        </g>
      )}
      {drag?.kind === "grid" && (
        <rect x={Math.min(drag.a.x, drag.b.x)} y={Math.min(drag.a.y, drag.b.y)} width={Math.abs(drag.b.x - drag.a.x)} height={Math.abs(drag.b.y - drag.a.y)} fill="rgba(80,160,255,0.15)" stroke="#5aa0ff" strokeWidth={sw * 2} />
      )}
      {tmpl && (
        <g pointerEvents="none" fill="rgba(217,83,79,0.3)" stroke="#d9534f" strokeWidth={sw * 2}>
          {tmpl.circle && <circle cx={tmpl.circle.c.x} cy={tmpl.circle.c.y} r={tmpl.circle.r} />}
          {tmpl.poly && <polygon points={tmpl.poly.map((p) => `${p.x},${p.y}`).join(" ")} />}
        </g>
      )}
      {ripples.map((r) => (
        <circle key={r.id} cx={r.p.x} cy={r.p.y} r={10} fill="none" stroke="#f2c14e" strokeWidth={sw * 4}>
          <animate attributeName="r" from="10" to={grid.size * 2.5} dur="1.2s" fill="freeze" />
          <animate attributeName="opacity" from="1" to="0" dur="1.2s" fill="freeze" />
        </circle>
      ))}
      {tvBox && (
        <g pointerEvents="none" aria-label="What the TV shows">
          <rect x={tvBox.cx - tvBox.w / 2} y={tvBox.cy - tvBox.h / 2} width={tvBox.w} height={tvBox.h} fill="rgba(242,177,60,0.08)" stroke="#f2b13c" strokeWidth={sw * 3} strokeDasharray={`${sw * 12} ${sw * 8}`} />
          <text x={tvBox.cx - tvBox.w / 2 + sw * 8} y={tvBox.cy - tvBox.h / 2 + sw * 28} fill="#f2b13c" fontSize={sw * 24} fontWeight={700}>
            TV
          </text>
        </g>
      )}
      {tool === "move" && hover && drag?.kind === "token" && (
        (() => {
          const t = state.tokens.find((x) => x.id === drag.id);
          if (!t) return null;
          const s = snapToken(grid, drag.at, t.cells);
          const half = (t.cells * grid.size) / 2;
          return <rect x={s.x - half} y={s.y - half} width={half * 2} height={half * 2} fill="rgba(242,193,78,0.2)" stroke="#f2c14e" strokeWidth={sw * 2} pointerEvents="none" />;
        })()
      )}
    </svg>
  );
}

/** One whiteboard drawing. Shared by the DM map and the TV. */
export function DrawingShape({ d, sw }: { d: Drawing; sw: number }) {
  const common = { stroke: d.color, strokeWidth: sw, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const, opacity: d.dmOnly ? 0.6 : 1 };
  switch (d.kind) {
    case "free":
    case "line":
      return <polyline points={d.points.map((p) => `${p.x},${p.y}`).join(" ")} {...common} />;
    case "rect": {
      const x = Math.min(d.a.x, d.b.x);
      const y = Math.min(d.a.y, d.b.y);
      return <rect x={x} y={y} width={Math.abs(d.b.x - d.a.x)} height={Math.abs(d.b.y - d.a.y)} {...common} />;
    }
    case "circle":
      return <circle cx={d.a.x} cy={d.a.y} r={Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y)} {...common} />;
    case "text":
      return (
        <text x={d.at.x} y={d.at.y} fontSize={d.size} fontWeight={600} fill={d.color} stroke="#000" strokeWidth={d.size / 8} paintOrder="stroke" opacity={d.dmOnly ? 0.6 : 1}>
          {d.text}
        </text>
      );
  }
}
