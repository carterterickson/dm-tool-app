"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { button, buttonQuiet, input, select } from "@/components/ui/styles";
import { FilterSelect } from "@/components/ui/filter-select";
import type { Pt } from "../geometry";
import { cellAtPx, cycleEdge, DF_PIECES, edgeAtPx, FLOORS, GROUNDS, idx, imageSize, inside, markSecret, MAX_CELLS, newPartId, paint, rectCells, reshape, resize, suggestSquares, type BuildDoc, type FloorCode, type Ground, type GridLines } from "./doc";
import type { BuilderApi } from "./live";
import { PROPS } from "./props";
import { renderBuild } from "./render";
import { fromTemplate, TEMPLATES, type TemplateKey } from "./templates";

type Tool = "room" | "paint" | "erase" | "door" | "secret" | "prop" | "mark" | "df";

const TOOLS: { key: Tool; label: string; hint: string }[] = [
  { key: "room", label: "Room", hint: "Drag a box to lay a floor. Walls draw themselves around it." },
  { key: "paint", label: "Paint", hint: "Drag over cells to paint the floor you picked." },
  { key: "erase", label: "Erase", hint: "Drag over cells to remove floor." },
  { key: "door", label: "Door", hint: "Click a wall: door, then secret door, then a gap. Inside a room, click to add a wall." },
  { key: "secret", label: "Secret", hint: "Drag over cells to make a secret area. Players can't see it until you reveal it. Drag again to clear." },
  { key: "prop", label: "Prop", hint: "Click to place the prop you picked. Click a prop to select it, drag to move, R to turn, Delete to remove." },
  { key: "mark", label: "Trap/note", hint: "Click to place a DM-only trap or note. Players never see these." },
  { key: "df", label: "Dwarven Forge", hint: "Click to place a true-size outline for a real Dwarven Forge piece." },
];

const PREVIEW_PX = 40;
const FLOOR_OPTIONS = Object.entries(FLOORS).map(([value, f]) => ({ value, label: f.label }));
const PROP_GROUPS = (["Furniture", "Dungeon", "Stores", "Outdoors"] as const).map((g) => ({
  label: g,
  options: Object.entries(PROPS)
    .filter(([, p]) => p.group === g)
    .map(([value, p]) => ({ value, label: p.label })),
}));

type Hit = { kind: "prop" | "df" | "mark"; id: string };

/**
 * "Build here" (Stage 8): start from a template, paint rooms (walls draw themselves), add doors,
 * props, secret areas, traps and Dwarven Forge outlines, then save it as a battle map with its
 * rooms ready to reveal. Layout: tool bar on top, one panel on the right (Carter's pick pending).
 */
export function MapBuilder({ worldId, api, initial, mapId, backHref, mapHref }: { worldId: string; api: BuilderApi; initial?: BuildDoc | null; mapId?: string | null; backHref: string; mapHref: (id: string) => string }) {
  const router = useRouter();
  const [doc, setDoc] = useState<BuildDoc>(() => initial ?? fromTemplate("crypt", 7));
  const [past, setPast] = useState<BuildDoc[]>([]);
  const [future, setFuture] = useState<BuildDoc[]>([]);
  const [draft, setDraft] = useState<BuildDoc | null>(null);
  const [tool, setTool] = useState<Tool>("room");
  const [floor, setFloor] = useState<FloorCode>("f");
  const [propKind, setPropKind] = useState("crate");
  const [piece, setPiece] = useState("2x2");
  const [markKind, setMarkKind] = useState<"trap" | "note">("trap");
  const [markText, setMarkText] = useState("");
  const [dm, setDm] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [sel, setSel] = useState<Hit | null>(null);
  const [saving, setSaving] = useState<"idle" | "saving" | "error">("idle");
  const [error, setError] = useState("");
  const [savedId, setSavedId] = useState<string | null>(mapId ?? null);
  const [dirty, setDirty] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ start: [number, number]; at: Pt; moved: Hit | null; base: BuildDoc; cells: Set<number> } | null>(null);

  const shown = draft ?? doc;
  const size = imageSize(shown, PREVIEW_PX);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let raf = requestAnimationFrame(() => {
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, c.width, c.height);
      renderBuild(ctx, shown, { px: PREVIEW_PX, dm, grid: true });
      if (sel) outlineSelection(ctx, shown, sel);
      raf = 0;
    });
    return () => cancelAnimationFrame(raf);
  }, [shown, dm, sel]);

  const commit = useCallback(
    (next: BuildDoc) => {
      if (next === doc) return;
      setPast((p) => [...p.slice(-60), doc]);
      setFuture([]);
      setDoc(next);
      setDirty(true);
    },
    [doc],
  );
  const undo = useCallback(() => {
    const prev = past[past.length - 1];
    if (!prev) return;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [doc, ...f]);
    setDoc(prev);
    setSel(null);
  }, [past, doc]);
  const redo = useCallback(() => {
    const next = future[0];
    if (!next) return;
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, doc]);
    setDoc(next);
  }, [future, doc]);

  const removeSel = useCallback(() => {
    if (!sel) return;
    commit({ ...doc, props: doc.props.filter((p) => p.id !== sel.id), df: doc.df.filter((p) => p.id !== sel.id), marks: doc.marks.filter((m) => m.id !== sel.id) });
    setSel(null);
  }, [sel, doc, commit]);
  const turnSel = useCallback(() => {
    if (!sel) return;
    const step = sel.kind === "df" ? 90 : 45;
    commit({ ...doc, props: doc.props.map((p) => (p.id === sel.id ? { ...p, rot: (p.rot + step) % 360 } : p)), df: doc.df.map((p) => (p.id === sel.id ? { ...p, rot: (p.rot + step) % 180 } : p)) });
  }, [sel, doc, commit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.key === "Delete" || e.key === "Backspace") && sel) {
        e.preventDefault();
        removeSel();
      } else if (e.key.toLowerCase() === "r" && sel) turnSel();
      else if (e.key === "Escape") setSel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, sel, removeSel, turnSel]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function point(e: React.PointerEvent): Pt {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  }

  function hit(p: Pt): Hit | null {
    const u = { x: p.x / PREVIEW_PX, y: p.y / PREVIEW_PX };
    for (const m of [...doc.marks].reverse()) if (Math.hypot(m.x - u.x, m.y - u.y) < 0.4) return { kind: "mark", id: m.id };
    for (const pr of [...doc.props].reverse()) {
      const d = PROPS[pr.kind];
      const s = pr.s ?? 1;
      if (d && Math.abs(pr.x - u.x) < (Math.max(d.w, d.h) * s) / 2 && Math.abs(pr.y - u.y) < (Math.max(d.w, d.h) * s) / 2) return { kind: "prop", id: pr.id };
    }
    for (const f of [...doc.df].reverse()) {
      const d = DF_PIECES[f.piece];
      if (d && Math.abs(f.x - u.x) < Math.max(d.w, d.h) / 2 && Math.abs(f.y - u.y) < Math.max(d.w, d.h) / 2) return { kind: "df", id: f.id };
    }
    return null;
  }

  function applyCells(base: BuildDoc, cells: number[]): BuildDoc {
    if (tool === "erase") return paint(base, cells, ".");
    if (tool === "secret") {
      const on = base.secret[cells[0]] !== "1";
      return markSecret(base, cells, on);
    }
    return paint(base, cells, floor);
  }

  function onDown(e: React.PointerEvent) {
    if (e.button !== 0) return;
    const p = point(e);
    const cell = cellAtPx(doc, PREVIEW_PX, p);
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const h = hit(p);
    if (h && (tool === "prop" || tool === "mark" || tool === "df")) {
      setSel(h);
      drag.current = { start: cell, at: p, moved: h, base: doc, cells: new Set() };
      return;
    }
    setSel(null);
    const u = { x: p.x / PREVIEW_PX, y: p.y / PREVIEW_PX };
    if (tool === "door") {
      const ed = edgeAtPx(doc, PREVIEW_PX, p);
      commit(cycleEdge(doc, ed.c, ed.r, ed.dir));
      return;
    }
    if (tool === "prop") {
      const id = newPartId("p");
      commit({ ...doc, props: [...doc.props, { id, kind: propKind, x: snapHalf(u.x), y: snapHalf(u.y), rot: 0 }] });
      setSel({ kind: "prop", id });
      return;
    }
    if (tool === "df") {
      const id = newPartId("d");
      const d = DF_PIECES[piece];
      // Snap so the piece's corner sits on a grid line (squares line up with real pieces).
      const sx = snapPiece(u.x, d.w);
      const sy = snapPiece(u.y, d.h);
      commit({ ...doc, df: [...doc.df, { id, piece, x: sx, y: sy, rot: 0 }] });
      setSel({ kind: "df", id });
      return;
    }
    if (tool === "mark") {
      const id = newPartId("m");
      commit({ ...doc, marks: [...doc.marks, { id, kind: markKind, x: u.x, y: u.y, text: markText.trim().slice(0, 60) }] });
      setSel({ kind: "mark", id });
      return;
    }
    if (!inside(doc, ...cell)) return;
    const cells = new Set([idx(doc, ...cell)]);
    drag.current = { start: cell, at: p, moved: null, base: doc, cells };
    setDraft(applyCells(doc, [...cells]));
  }

  function onMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const p = point(e);
    if (d.moved) {
      const dx = (p.x - d.at.x) / PREVIEW_PX;
      const dy = (p.y - d.at.y) / PREVIEW_PX;
      const mv = <T extends { id: string; x: number; y: number }>(list: T[], snap: (v: number) => number) => list.map((x) => (x.id === d.moved!.id ? { ...x, x: snap(x.x + dx), y: snap(x.y + dy) } : x));
      const base = d.base;
      setDraft({ ...base, props: mv(base.props, (v) => v), df: mv(base.df, (v) => v), marks: mv(base.marks, (v) => v) });
      return;
    }
    const cell = cellAtPx(doc, PREVIEW_PX, p);
    if (tool === "room") {
      setDraft(paint(d.base, rectCells(d.base, d.start[0], d.start[1], cell[0], cell[1]), floor));
      return;
    }
    if (!inside(doc, ...cell)) return;
    const i = idx(doc, ...cell);
    if (d.cells.has(i)) return;
    d.cells.add(i);
    setDraft(applyCells(d.base, [...d.cells]));
  }

  function onUp() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (draft) {
      if (d.moved) {
        // Props settle on half cells; Dwarven Forge pieces on the grid.
        const snapDf = (list: BuildDoc["df"]) =>
          list.map((x) => {
            if (x.id !== d.moved!.id) return x;
            const p = DF_PIECES[x.piece] ?? { w: 1, h: 1 };
            const [w, h] = x.rot % 180 ? [p.h, p.w] : [p.w, p.h];
            return { ...x, x: snapPiece(x.x, w), y: snapPiece(x.y, h) };
          });
        const snapProps = (list: BuildDoc["props"]) => list.map((x) => (x.id === d.moved!.id ? { ...x, x: snapHalf(x.x), y: snapHalf(x.y) } : x));
        commit({ ...draft, df: snapDf(draft.df), props: snapProps(draft.props) });
      } else commit(draft);
    }
    setDraft(null);
  }

  function newFrom(key: TemplateKey, seed = Math.floor(Math.random() * 1e9)) {
    commit(fromTemplate(key, seed, { shape: doc.shape, lines: doc.lines, name: key === doc.template ? doc.name : undefined }));
    setSel(null);
  }

  async function save() {
    setSaving("saving");
    setError("");
    try {
      const { mapId: id } = await api.save({ worldId, mapId: savedId, doc });
      setSavedId(id);
      setDirty(false);
      setSaving("idle");
      router.push(mapHref(id));
    } catch (e) {
      setSaving("error");
      setError(e instanceof Error ? e.message : "Couldn't save the map");
    }
  }

  const hint = TOOLS.find((t) => t.key === tool)?.hint ?? "";
  const selected = sel && (sel.kind === "prop" ? doc.props.find((p) => p.id === sel.id) : sel.kind === "df" ? doc.df.find((p) => p.id === sel.id) : doc.marks.find((m) => m.id === sel.id));
  const tplOptions = useMemo(() => [{ options: TEMPLATES.map((t) => ({ value: t.key, label: t.label })) }], []);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface px-3 py-2" role="toolbar" aria-label="Map maker tools">
        <Link href={backHref} className="mr-1 shrink-0 text-sm text-muted hover:text-text">
          ← Maps
        </Link>
        <input aria-label="Map name" className={`${input} max-w-48 font-semibold`} value={doc.name} onChange={(e) => setDoc({ ...doc, name: e.target.value.slice(0, 200) })} onBlur={() => setDirty(true)} />
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Tool">
          {TOOLS.map((t) => (
            <button key={t.key} type="button" aria-pressed={tool === t.key} className={chip(tool === t.key)} onClick={() => setTool(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button type="button" className={small} onClick={undo} disabled={!past.length} aria-label="Undo">
            Undo
          </button>
          <button type="button" className={small} onClick={redo} disabled={!future.length} aria-label="Redo">
            Redo
          </button>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={dm} onChange={(e) => setDm(e.target.checked)} />
            DM view
          </label>
          <button type="button" className={button} onClick={save} disabled={saving === "saving"}>
            {saving === "saving" ? "Saving…" : savedId ? "Save changes" : "Save map"}
          </button>
        </div>
      </div>
      <p className="border-b border-border bg-surface-2 px-3 py-1.5 text-sm text-muted" role="status">
        {error ? <span className="text-bad">{error}</span> : hint}
      </p>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="min-h-[50vh] min-w-0 flex-1 overflow-auto bg-[#1b1a18] p-3">
          <canvas
            ref={canvas}
            width={size.width}
            height={size.height}
            aria-label={`${doc.name}: map being built`}
            role="img"
            className="mx-auto block touch-none select-none"
            style={{ width: `${zoom * 100}%`, maxWidth: zoom === 1 ? size.width * 1.6 : undefined, cursor: tool === "prop" || tool === "mark" || tool === "df" ? "copy" : "crosshair" }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          />
        </div>
        <aside className="flex w-full shrink-0 flex-col gap-4 border-t border-border bg-surface p-4 lg:w-72 lg:border-t-0 lg:border-l" aria-label="Map maker settings">
          {(tool === "room" || tool === "paint") && (
            <Field label="Floor">
              <FilterSelect label="Floor" hideLabel value={floor} onChange={(v) => setFloor(v as FloorCode)} groups={[{ options: FLOOR_OPTIONS }]} />
            </Field>
          )}
          {tool === "prop" && (
            <Field label="Prop to place">
              <FilterSelect label="Prop" hideLabel value={propKind} onChange={setPropKind} groups={PROP_GROUPS} />
            </Field>
          )}
          {tool === "df" && (
            <Field label="Dwarven Forge piece">
              <FilterSelect label="Piece" hideLabel value={piece} onChange={setPiece} groups={[{ options: Object.entries(DF_PIECES).map(([value, d]) => ({ value, label: d.label })) }]} />
              <span className="text-xs text-muted">True size: 1 cell = 1 inch on a calibrated TV. 2×2 and 8×8 are measured; other sizes are scaled from them.</span>
            </Field>
          )}
          {tool === "mark" && (
            <>
              <Field label="Kind">
                <div className="flex gap-1" role="group" aria-label="Mark kind">
                  {(["trap", "note"] as const).map((k) => (
                    <button key={k} type="button" aria-pressed={markKind === k} className={chip(markKind === k)} onClick={() => setMarkKind(k)}>
                      {k === "trap" ? "Trap" : "Note"}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Label (optional)">
                <input className={input} value={markText} maxLength={60} placeholder={markKind === "trap" ? "Pit trap, DC 13" : "Cultists wait here"} onChange={(e) => setMarkText(e.target.value)} />
              </Field>
            </>
          )}
          {selected && (
            <div className="flex flex-col gap-2 rounded-md border border-border p-3">
              <p className="text-sm font-semibold">
                {sel?.kind === "prop" ? PROPS[(selected as BuildDoc["props"][number]).kind]?.label : sel?.kind === "df" ? DF_PIECES[(selected as BuildDoc["df"][number]).piece]?.label : "Mark"}
              </p>
              {sel?.kind === "mark" && (
                <input className={input} aria-label="Mark label" value={(selected as BuildDoc["marks"][number]).text} maxLength={60} onChange={(e) => setDoc({ ...doc, marks: doc.marks.map((m) => (m.id === sel.id ? { ...m, text: e.target.value } : m)) })} />
              )}
              <div className="flex gap-2">
                {sel?.kind !== "mark" && (
                  <button type="button" className={small} onClick={turnSel}>
                    Turn (R)
                  </button>
                )}
                <button type="button" className={small} onClick={removeSel}>
                  Remove
                </button>
              </div>
            </div>
          )}
          {suggestSquares(doc) && (
            <div className="rounded-md border border-[#f2b13c] bg-[#f2b13c]/10 p-3 text-sm">
              <p>This map has {doc.df.length} Dwarven Forge pieces. They line up best on squares.</p>
              <button type="button" className={`${small} mt-2`} onClick={() => commit({ ...doc, shape: "square" })}>
                Switch to squares
              </button>
            </div>
          )}
          <hr className="border-border" />
          <Field label="Start from">
            <FilterSelect label="Template" hideLabel value={doc.template} onChange={(v) => newFrom(v as TemplateKey)} groups={tplOptions} />
            <button type="button" className={small} onClick={() => newFrom(doc.template as TemplateKey)}>
              Reroll this template
            </button>
          </Field>
          <Field label="Grid">
            <div className="flex gap-1" role="group" aria-label="Grid">
              {(["hex", "square"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={doc.shape === s} className={chip(doc.shape === s)} onClick={() => commit(reshape(doc, s))}>
                  {s === "hex" ? "Hexes" : "Squares"}
                </button>
              ))}
            </div>
            <select aria-label="Grid lines" className={select} value={doc.lines} onChange={(e) => commit({ ...doc, lines: e.target.value as GridLines })}>
              <option value="faint">Faint lines</option>
              <option value="etched">Etched lines</option>
              <option value="corners">Corners only</option>
            </select>
          </Field>
          <Field label="Around the floors">
            <select aria-label="Ground" className={select} value={doc.ground} onChange={(e) => commit({ ...doc, ground: e.target.value as Ground })}>
              {Object.entries(GROUNDS).map(([k, g]) => (
                <option key={k} value={k}>
                  {g.label}
                </option>
              ))}
            </select>
            <select aria-label="Walls" className={select} value={doc.walls} onChange={(e) => commit({ ...doc, walls: e.target.value as BuildDoc["walls"] })}>
              <option value="stone">Stone walls</option>
              <option value="rough">Rough cave walls</option>
              <option value="wood">Wooden walls</option>
              <option value="none">No walls (outdoors)</option>
            </select>
          </Field>
          <Field label={`Size: ${doc.cols} × ${doc.rows} cells`}>
            <div className="flex items-center gap-2">
              <SizeInput label="Columns" value={doc.cols} onApply={(n) => commit(resize(doc, n, doc.rows))} />
              <span className="text-muted">×</span>
              <SizeInput label="Rows" value={doc.rows} onApply={(n) => commit(resize(doc, doc.cols, n))} />
            </div>
            <span className="text-xs text-muted">Type a size from {MIN_SIZE} to {MAX_CELLS}, then press Enter or click away. Undo brings back anything cut off.</span>
          </Field>
          <Field label="Zoom">
            <div className="flex flex-wrap gap-1">
              {[0.75, 1, 1.5, 2].map((z) => (
                <button key={z} type="button" aria-pressed={zoom === z} className={chip(zoom === z)} onClick={() => setZoom(z)}>
                  {z * 100}%
                </button>
              ))}
            </div>
          </Field>
        </aside>
      </div>
    </div>
  );
}

const chip = (on: boolean) => `inline-flex min-h-10 shrink-0 items-center rounded-md border px-3 text-sm font-medium ${on ? "border-accent bg-accent text-accent-text" : "border-border bg-surface text-text hover:bg-surface-2"}`;
const small = buttonQuiet.replace("px-4", "px-3");
const snapHalf = (v: number) => Math.round(v * 2) / 2;
/** Centers a piece `len` cells long so its edge sits on a grid line. */
const snapPiece = (v: number, len: number) => Math.round(v - len / 2) + len / 2;

/** Hex ↔ square keeps the painted cells (same columns and rows). */
const MIN_SIZE = 4;

/**
 * A cell count that only changes the map once the DM is done typing (Enter or leaving the box).
 * Typing applied every keystroke, so backspacing 30 to retype 40 cut the map down to 4 first.
 */
function SizeInput({ label, value, onApply }: { label: string; value: number; onApply: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const apply = () => {
    if (draft === null) return;
    const n = Math.round(Number(draft));
    setDraft(null);
    if (draft.trim() === "" || !Number.isFinite(n)) return;
    const next = Math.min(MAX_CELLS, Math.max(MIN_SIZE, n));
    if (next !== value) onApply(next);
  };
  return (
    <input
      aria-label={label}
      type="number"
      inputMode="numeric"
      min={MIN_SIZE}
      max={MAX_CELLS}
      className={input}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={apply}
      onKeyDown={(e) => {
        if (e.key === "Enter") apply();
        if (e.key === "Escape") setDraft(null);
      }}
    />
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </div>
  );
}

function outlineSelection(ctx: CanvasRenderingContext2D, doc: BuildDoc, sel: Hit) {
  const px = PREVIEW_PX;
  let x = 0;
  let y = 0;
  let r = px * 0.5;
  if (sel.kind === "prop") {
    const p = doc.props.find((q) => q.id === sel.id);
    const d = p && PROPS[p.kind];
    if (!p || !d) return;
    x = p.x;
    y = p.y;
    r = (Math.max(d.w, d.h) * (p.s ?? 1) * px) / 2 + 4;
  } else if (sel.kind === "df") {
    const p = doc.df.find((q) => q.id === sel.id);
    const d = p && DF_PIECES[p.piece];
    if (!p || !d) return;
    x = p.x;
    y = p.y;
    r = (Math.max(d.w, d.h) * px) / 2 + 4;
  } else {
    const m = doc.marks.find((q) => q.id === sel.id);
    if (!m) return;
    x = m.x;
    y = m.y;
    r = px * 0.4;
  }
  ctx.save();
  ctx.strokeStyle = "#7cc1a9";
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(x * px - r, y * px - r, r * 2, r * 2);
  ctx.restore();
}
