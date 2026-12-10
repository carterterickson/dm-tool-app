"use client";

import Link from "next/link";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { FilterSelect } from "@/components/ui/filter-select";
import { buttonQuiet, input } from "@/components/ui/styles";
import type { CombatState } from "@/features/combat/combat";
import { tvDrawings, tvTokens } from "@/features/display/protocol";
import { useDisplaySender } from "@/features/display/sender";
import { MAP_CHANNEL, type MapChannelMessage } from "@/features/dungeons/api";
import { TvControls } from "@/features/display/tv-controls";
import { TvPairing } from "@/features/display/tv-pairing";
import type { MapRecord, MapsApi } from "./api";
import { MapSizeSelect } from "./map-size-select";
import { ToolIcon } from "./tool-icons";
import {
  BattleMap,
  type DrawSettings,
  type FogMode,
  type Tool,
  type View,
} from "./battle-map";
import { renderFogFrame } from "./fog-frame";
import {
  fitGrid,
  SIZE_CELLS,
  type Grid,
  type Pt,
  type Template,
} from "./geometry";
import {
  areaRevealed,
  newId,
  reduceMap,
  tokensFromCombat,
  type MapState,
  type Token,
} from "./state";

/** Cockpit tabs broadcast the live fight here so tokens show HP and the active turn. */
export const COMBAT_CHANNEL = "dm-tool-combat";

// Grouped so the bar reads as sections: what you do at the table, revealing rooms, marking up, setup.
const TOOL_GROUPS: { label: string; tools: { key: Tool; label: string; hint: string }[] }[] = [
  {
    label: "At the table",
    tools: [
      { key: "move", label: "Move", hint: "Drag tokens, drag the map to pan (or hold Space and drag with any tool), scroll or pinch to zoom." },
      { key: "measure", label: "Measure", hint: "Drag to measure a distance (2024 rules: every square is 5 ft)." },
      { key: "area", label: "Spell area", hint: "Drag from the caster to aim a cone, line, sphere or cube. Esc clears it." },
      { key: "ping", label: "Ping", hint: "Click to flash a spot on your screen and the players' TV." },
    ],
  },
  {
    label: "Reveal rooms",
    tools: [
      { key: "reveal-rect", label: "Box", hint: "Drag a box to show that part to players, hide it again, or save it as a room. It snaps to whole squares or hexes. Hold Space and drag to move the map." },
      { key: "reveal-poly", label: "Shape", hint: "Click corners around an odd-shaped area; click the first corner or press Enter to finish." },
      { key: "brush", label: "Brush", hint: "Paint over the map to show or hide it, square by square." },
    ],
  },
  {
    label: "Mark up",
    tools: [{ key: "draw", label: "Draw", hint: "Sketch on the map like a whiteboard. Players see it unless “DM only” is ticked." }],
  },
  {
    label: "Set up",
    tools: [{ key: "grid", label: "Fit grid", hint: "Drag across a run of squares on the picture, then say how many, to line the grid up." }],
  },
];
const TOOLS = TOOL_GROUPS.flatMap((g) => g.tools);

const chip = (on: boolean) =>
  `inline-flex min-h-10 shrink-0 items-center rounded-md border px-3 text-sm font-medium ${on ? "border-accent bg-accent text-accent-text" : "border-border bg-surface text-text hover:bg-surface-2"}`;
const small = buttonQuiet.replace("px-4", "px-3");
const inputAuto = input.replace("w-full", "w-auto");

export function MapWorkspace({
  api,
  map,
  initialState,
  sessionId,
  combat: initialCombat,
  backHref,
  backLabel = "Maps",
  art = [],
  maps,
  editHref,
}: {
  /** Maps built in the map maker: where to change the design. */
  editHref?: string;
  /** Other maps in the world, for "Sits inside". */
  maps?: { id: string; name: string }[];
  /** Token and portrait images, signed for the session; tokens store only the asset id. */
  art?: {
    assetId: string;
    entityId?: string;
    name: string;
    src: string;
    role: "token" | "portrait";
  }[];
  api: MapsApi;
  map: MapRecord;
  initialState: MapState;
  sessionId: string | null;
  combat?: CombatState | null;
  backHref: string;
  /** "Run" when the map was opened from a session. */
  backLabel?: string;
}) {
  const image = map.image;
  const [saved, dispatch] = useReducer(reduceMap, initialState);
  // Resolve token art from asset ids (signed URLs expire, so they aren't stored).
  const artById = useMemo(
    () => new Map(art.map((a) => [a.assetId, a.src])),
    [art],
  );
  const state = useMemo<MapState>(
    () => ({
      ...saved,
      tokens: saved.tokens.map((t) =>
        t.assetId && artById.has(t.assetId)
          ? { ...t, img: artById.get(t.assetId) }
          : t,
      ),
    }),
    [saved, artById],
  );
  const [grid, setGrid] = useState<Grid>(map.grid);
  const [tool, setTool] = useState<Tool>("move");
  const [fogMode, setFogMode] = useState<FogMode>("reveal");
  const [draw, setDraw] = useState<DrawSettings>({
    kind: "free",
    color: "#f2c14e",
    text: "",
    dmOnly: false,
  });
  const [brushCells, setBrushCells] = useState(2);
  const [template, setTemplate] = useState<{ shape: Template; feet: number }>({
    shape: "cone",
    feet: 15,
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [combat, setCombat] = useState<CombatState | null>(
    initialCombat ?? null,
  );
  const [live, setLive] = useState(false);
  const [follow, setFollow] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [pendingGrid, setPendingGrid] = useState<{ a: Pt; b: Pt } | null>(null);
  const [gridCells, setGridCells] = useState("5");
  const [view, setView] = useState<View>({
    x: 0,
    y: 0,
    w: image?.width ?? 1000,
    h: image?.height ?? 1000,
  });
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">(
    "saved",
  );
  // Full window: the map covers the app shell and the side panel.
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" &&
      !(e.target as HTMLElement).closest("input, textarea, select") &&
      setFull(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);
  const [newToken, setNewToken] = useState({
    name: "",
    size: "medium",
    side: "foe" as Token["side"],
    assetId: "",
  });
  const tv = useDisplaySender();
  const img = useRef<HTMLImageElement | null>(null);
  const first = useRef(true);

  // Load the image once for baking TV frames. crossOrigin keeps the canvas exportable.
  useEffect(() => {
    if (!image) return;
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.src = image.src;
    el.decode()
      .then(() => (img.current = el))
      .catch(() => {});
  }, [image]);

  // Live fight from the cockpit.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(COMBAT_CHANNEL);
    ch.onmessage = (e: MessageEvent<{ combat: CombatState }>) =>
      e.data?.combat && setCombat(e.data.combat);
    ch.postMessage({ ask: true });
    return () => ch.close();
  }, []);

  // Rooms revealed or linked from the dungeon view (F-04.06) apply here at once, then reach the TV.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(MAP_CHANNEL);
    ch.onmessage = (e: MessageEvent<MapChannelMessage>) => {
      const m = e.data;
      if (m?.mapId !== map.id) return;
      if (m.type === "area-fog")
        dispatch({ type: "area-fog", id: m.areaId, op: m.op });
      if (m.type === "area-link")
        dispatch({
          type: "area-update",
          id: m.areaId,
          patch: { entityId: m.roomId ?? undefined },
        });
    };
    return () => ch.close();
  }, [map.id]);

  // Autosave tokens and fog (T-08.04.05).
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      setSaveState("saving");
      api
        .saveState({ mapId: map.id, sessionId, state: saved })
        .then(() => setSaveState("saved"))
        .catch(() => setSaveState("error"));
    }, 700);
    return () => clearTimeout(t);
  }, [saved, api, map.id, sessionId]);

  // TV: re-bake the fogged frame when fog or grid changes, debounced. Tokens, turn and view
  // travel as tiny scene messages without a re-bake.
  const [frameId, setFrameId] = useState(0);
  useEffect(() => {
    if (!live || !image) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const source = img.current;
      if (!source) return;
      const f = await renderFogFrame(
        source,
        image,
        state.fog,
        grid,
        showGrid,
      ).catch(() => null);
      if (!f || cancelled) return;
      const id = Date.now();
      tv.frame({ mapId: map.id, frame: id, ...f });
      setFrameId(id);
    }, 60);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [live, image, state.fog, grid, showGrid, tv, map.id]);

  useEffect(() => {
    if (!live || !image || !frameId) return;
    tv.show({
      mode: "map",
      mapId: map.id,
      frame: frameId,
      width: image.width,
      height: image.height,
      grid,
      tokens: tvTokens(state, combat),
      drawings: tvDrawings(state),
      view: follow ? view : undefined,
      // A TV at true size follows the middle of this map view (#434 pick A).
      center: tv.tvSize ? { x: Math.round(view.x + view.w / 2), y: Math.round(view.y + view.h / 2) } : undefined,
    });
  }, [live, frameId, tv, image, map.id, grid, state, combat, follow, view]);

  if (!image)
    return (
      <div className="p-6 text-sm text-muted">
        This map has no image yet.{" "}
        <Link className="underline" href={backHref}>
          Back to maps
        </Link>
      </div>
    );

  const sel = state.tokens.find((t) => t.id === selected);
  const hint = TOOLS.find((t) => t.key === tool)?.hint;

  function addToken() {
    const name = newToken.name.trim();
    if (!name) return;
    const cells = SIZE_CELLS[newToken.size] ?? 1;
    const at = { x: view.x + view.w / 2, y: view.y + view.h / 2 };
    dispatch({
      type: "token-add",
      token: {
        id: newId("t"),
        name,
        x: at.x,
        y: at.y,
        cells,
        side: newToken.side,
        assetId: newToken.assetId || undefined,
      },
    });
    setNewToken({ ...newToken, name: "", assetId: "" });
  }

  function placeCombat() {
    if (!combat) return;
    const at = { x: view.x + grid.size * 1.5, y: view.y + grid.size * 1.5 };
    const byEntity = new Map<string, string>();
    for (const a of [...art].sort((x) => (x.role === "token" ? 1 : -1)))
      if (a.entityId) byEntity.set(a.entityId, a.assetId);
    const entityOf = new Map(combat.combatants.map((c) => [c.id, c.entityId]));
    for (const token of tokensFromCombat(state, combat, grid, at)) {
      const e = token.combatantId ? entityOf.get(token.combatantId) : undefined;
      dispatch({
        type: "token-add",
        token: { ...token, assetId: e ? byEntity.get(e) : undefined },
      });
    }
  }

  function fitPendingGrid() {
    if (!pendingGrid) return;
    const g = fitGrid(
      grid,
      pendingGrid.a,
      pendingGrid.b,
      Number(gridCells) || 1,
    );
    setGrid(g);
    setPendingGrid(null);
    setTool("move");
    api.saveMap({ mapId: map.id, grid: g }).catch(() => setSaveState("error"));
  }

  return (
    <div
      className={
        full
          ? "fixed inset-0 z-50 flex flex-col bg-bg"
          : "flex min-h-0 flex-1 flex-col lg:flex-row"
      }
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface px-3 py-2">
          <Link
            href={backHref}
            className="shrink-0 text-sm text-muted hover:text-text"
          >
            ← {backLabel}
          </Link>
          <h1 className="mr-auto shrink-0 truncate text-sm font-semibold">
            {map.name}
          </h1>
          <span className="shrink-0 text-xs text-muted" role="status">
            {saveState === "saving"
              ? "Saving…"
              : saveState === "error"
                ? "Not saved"
                : "Saved"}
          </span>
          <button
            type="button"
            aria-pressed={live}
            onClick={() => setLive(!live)}
            className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-md border px-3 text-sm font-semibold ${live ? "border-accent bg-accent text-accent-text" : "border-accent bg-surface text-accent hover:bg-surface-2"}`}
          >
            <span aria-hidden="true" className={`size-2 rounded-full ${live ? "bg-accent-text" : "bg-border"}`} />
            {live ? "Players see this map" : "Show to players"}
          </button>
          {editHref && (
            <Link href={editHref} className={small}>
              Edit design
            </Link>
          )}
        </div>
        {/* Phone: one grouped dropdown keeps the map in view; laptop: the grouped bar below. */}
        <div className="border-b border-border bg-surface px-3 py-2 sm:hidden">
          <FilterSelect
            label="Tool"
            value={tool}
            onChange={(v) => setTool(v as Tool)}
            groups={TOOL_GROUPS.map((g) => ({ label: g.label, options: g.tools.map((t) => ({ value: t.key, label: t.label })) }))}
          />
        </div>
        <div
          className="hidden flex-wrap items-end gap-x-4 gap-y-2 border-b border-border bg-surface px-3 py-2 sm:flex"
          role="toolbar"
          aria-label="Map tools"
        >
          {TOOL_GROUPS.map((g) => (
            <div key={g.label} role="group" aria-label={g.label} className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">{g.label}</span>
              <div className="flex flex-wrap gap-1">
                {g.tools.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    title={t.hint}
                    aria-pressed={tool === t.key}
                    className={`${chip(tool === t.key)} gap-1.5`}
                    onClick={() => setTool(t.key)}
                  >
                    <ToolIcon tool={t.key} />
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 border-b border-border bg-surface-2 px-3 py-1.5 text-xs text-muted">
          <span>
            <b className="font-semibold text-text">{TOOLS.find((t) => t.key === tool)?.label}:</b> {hint}
          </span>
          {["reveal-rect", "reveal-poly", "brush"].includes(tool) && (
            <span
              className="flex items-center gap-1"
              role="group"
              aria-label="Fog mode"
            >
              <button
                type="button"
                aria-pressed={fogMode === "reveal"}
                className={chip(fogMode === "reveal")}
                onClick={() => setFogMode("reveal")}
              >
                Reveal
              </button>
              <button
                type="button"
                aria-pressed={fogMode === "hide"}
                className={chip(fogMode === "hide")}
                onClick={() => setFogMode("hide")}
              >
                Hide
              </button>
              {tool !== "brush" && (
                <button
                  type="button"
                  aria-pressed={fogMode === "room"}
                  className={chip(fogMode === "room")}
                  onClick={() => setFogMode("room")}
                >
                  Save as room
                </button>
              )}
            </span>
          )}
          {tool === "brush" && (
            <label className="flex items-center gap-1">
              Brush
              <select
                className="rounded border border-border bg-surface px-1 py-1"
                value={brushCells}
                onChange={(e) => setBrushCells(Number(e.target.value))}
              >
                {[1, 2, 3, 5].map((n) => (
                  <option key={n} value={n}>
                    {n * grid.feet} ft
                  </option>
                ))}
              </select>
            </label>
          )}
          {tool === "draw" && (
            <span
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label="Drawing"
            >
              {(["free", "line", "rect", "circle", "text"] as const).map(
                (k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={draw.kind === k}
                    className={chip(draw.kind === k)}
                    onClick={() => setDraw({ ...draw, kind: k })}
                  >
                    {
                      {
                        free: "Pen",
                        line: "Line",
                        rect: "Box",
                        circle: "Circle",
                        text: "Text",
                      }[k]
                    }
                  </button>
                ),
              )}
              {["#f2c14e", "#e5534b", "#4a9eff", "#ffffff", "#111111"].map(
                (c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${c}`}
                    aria-pressed={draw.color === c}
                    onClick={() => setDraw({ ...draw, color: c })}
                    className={`size-7 rounded-full border-2 ${draw.color === c ? "border-accent" : "border-border"}`}
                    style={{ background: c }}
                  />
                ),
              )}
              {draw.kind === "text" && (
                <input
                  aria-label="Text to place"
                  placeholder="Text, then click the map"
                  className="rounded border border-border bg-surface px-2 py-1"
                  value={draw.text}
                  onChange={(e) => setDraw({ ...draw, text: e.target.value })}
                />
              )}
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={draw.dmOnly}
                  onChange={(e) =>
                    setDraw({ ...draw, dmOnly: e.target.checked })
                  }
                />
                DM only
              </label>
              <button
                type="button"
                className={chip(false)}
                onClick={() => dispatch({ type: "draw-undo" })}
                disabled={!state.drawings.length}
              >
                Undo
              </button>
              <button
                type="button"
                className={chip(false)}
                onClick={() => dispatch({ type: "draw-clear" })}
                disabled={!state.drawings.length}
              >
                Clear
              </button>
            </span>
          )}
          {tool === "area" && (
            <span className="flex items-center gap-1">
              <select
                aria-label="Area shape"
                className="rounded border border-border bg-surface px-1 py-1"
                value={template.shape}
                onChange={(e) =>
                  setTemplate({
                    ...template,
                    shape: e.target.value as Template,
                  })
                }
              >
                {(["cone", "sphere", "line", "cube"] as const).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <input
                aria-label="Area size in feet"
                type="number"
                min={5}
                step={5}
                className="w-16 rounded border border-border bg-surface px-1 py-1"
                value={template.feet}
                onChange={(e) =>
                  setTemplate({
                    ...template,
                    feet: Number(e.target.value) || 5,
                  })
                }
              />
              ft
            </span>
          )}
          {pendingGrid && (
            <form
              className="flex items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                fitPendingGrid();
              }}
            >
              <label>
                Squares across{" "}
                <input
                  aria-label="Squares across"
                  type="number"
                  min={1}
                  className="w-14 rounded border border-border bg-surface px-1 py-1"
                  value={gridCells}
                  onChange={(e) => setGridCells(e.target.value)}
                  autoFocus
                />
              </label>
              <button type="submit" className={chip(true)}>
                Fit grid
              </button>
            </form>
          )}
        </div>
        <div
          className={`relative ${full ? "min-h-0 flex-1" : "h-[62vh] min-h-80 lg:h-[calc(100dvh-9rem)]"}`}
        >
          <BattleMap
            image={image}
            grid={grid}
            state={state}
            dispatch={dispatch}
            tool={tool}
            fogMode={
              tool === "brush" && fogMode === "room" ? "reveal" : fogMode
            }
            draw={draw}
            brushCells={brushCells}
            template={template}
            combat={combat}
            selected={selected}
            onSelect={setSelected}
            onPing={(p) => tv.ping(p.x, p.y)}
            onGridFit={(a, b) => setPendingGrid({ a, b })}
            view={view}
            onView={setView}
            tvBox={live && tv.tvSize && grid.type !== "none" ? { cx: view.x + view.w / 2, cy: view.y + view.h / 2, w: tv.tvSize.w * grid.size, h: tv.tvSize.h * grid.size } : undefined}
          />
          <div className="absolute right-2 bottom-2 flex gap-1">
            <button
              type="button"
              aria-label="Zoom in"
              className={small}
              onClick={() =>
                setView((v) => ({
                  x: v.x + v.w * 0.1,
                  y: v.y + v.h * 0.1,
                  w: v.w * 0.8,
                  h: v.h * 0.8,
                }))
              }
            >
              +
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              className={small}
              onClick={() =>
                setView((v) => ({
                  x: v.x - v.w * 0.125,
                  y: v.y - v.h * 0.125,
                  w: v.w * 1.25,
                  h: v.h * 1.25,
                }))
              }
            >
              −
            </button>
            <button
              type="button"
              className={small}
              onClick={() =>
                setView({ x: 0, y: 0, w: image.width, h: image.height })
              }
            >
              Fit
            </button>
            <button
              type="button"
              aria-pressed={full}
              className={small}
              onClick={() => setFull((f) => !f)}
              title={
                full
                  ? "Back to the side panel (Esc)"
                  : "Fill the window with the map"
              }
            >
              {full ? "Exit full window" : "Full window"}
            </button>
          </div>
        </div>
      </div>

      <aside
        className={`${full ? "hidden" : "flex"} w-full shrink-0 flex-col gap-5 overflow-y-auto border-t border-border bg-surface p-4 lg:w-80 lg:border-t-0 lg:border-l`}
      >
        <section aria-label="Players see" className="flex flex-col gap-2 rounded-lg border border-accent/40 bg-accent-soft p-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Players see</h2>
            <button type="button" className={small} onClick={tv.openTv}>
              Open TV window
            </button>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={live}
              onChange={(e) => setLive(e.target.checked)}
            />
            Show this map on the TV
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={follow}
              onChange={(e) => setFollow(e.target.checked)}
            />
            TV follows my zoom
          </label>
          {live && tv.tvSize && (
            <p className="text-xs text-text" role="status">
              The TV is at 1 cell = 1 inch. Move your map to move the TV; the dashed box shows what players see.
            </p>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showGrid}
              onChange={(e) => setShowGrid(e.target.checked)}
            />
            Grid on the TV
          </label>
          <p className="text-xs text-muted">
            Players see only revealed areas and visible tokens. Hidden tokens
            and HP numbers never reach the TV.
          </p>
          <TvPairing />
        </section>

        <TvControls
          tv={{
            ...tv,
            show: (scene) => {
              // Another scene replaces the map on the TV until Carter ticks it again.
              setLive(false);
              tv.show(scene);
            },
          }}
          combat={combat}
          title={map.name}
          openButton={false}
          liveElsewhere={live}
        />

        <section aria-label="Rooms" className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">Rooms and fog</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={small}
              onClick={() => dispatch({ type: "fog-undo" })}
              disabled={!state.fog.ops.length}
            >
              Undo
            </button>
            <button
              type="button"
              className={small}
              onClick={() => dispatch({ type: "fog-reset" })}
            >
              Cover all
            </button>
            <button
              type="button"
              className={small}
              onClick={() => dispatch({ type: "fog-reset", revealAll: true })}
            >
              Reveal all
            </button>
          </div>
          {!state.areas.length && (
            <p className="text-xs text-muted">
              Draw a Box or Shape with “Save as room” to reveal it later in one
              click.
            </p>
          )}
          <ul className="flex flex-col gap-1">
            {state.areas.map((a) => {
              const open = areaRevealed(state.fog, a);
              return (
                <li key={a.id} className="flex items-center gap-1">
                  <input
                    aria-label={`Room name ${a.label}`}
                    className="min-w-0 flex-1 rounded border border-transparent bg-transparent min-h-11 px-1 py-1 sm:min-h-9 text-sm hover:border-border"
                    value={a.label}
                    onChange={(e) =>
                      dispatch({
                        type: "area-update",
                        id: a.id,
                        patch: { label: e.target.value },
                      })
                    }
                  />
                  <button
                    type="button"
                    className={small}
                    aria-label={`${open ? "Hide" : "Reveal"} ${a.label}`}
                    onClick={() =>
                      dispatch({
                        type: "area-fog",
                        id: a.id,
                        op: open ? "hide" : "reveal",
                      })
                    }
                  >
                    {open ? "Hide" : "Reveal"}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete room ${a.label}`}
                    className="px-2 text-muted hover:text-text"
                    onClick={() => dispatch({ type: "area-remove", id: a.id })}
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-label="Tokens" className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Tokens</h2>
            {combat && combat.combatants.length > 0 && (
              <button type="button" className={small} onClick={placeCombat}>
                Place combatants
              </button>
            )}
          </div>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addToken();
            }}
          >
            <input
              className={input.replace("w-full", "min-w-0 flex-1")}
              aria-label="Token name"
              placeholder="Name"
              value={newToken.name}
              onChange={(e) =>
                setNewToken({ ...newToken, name: e.target.value })
              }
            />
            <select
              aria-label="Token size"
              className={inputAuto}
              value={newToken.size}
              onChange={(e) =>
                setNewToken({ ...newToken, size: e.target.value })
              }
            >
              {Object.keys(SIZE_CELLS).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Token side"
              className={inputAuto}
              value={newToken.side}
              onChange={(e) =>
                setNewToken({
                  ...newToken,
                  side: e.target.value as Token["side"],
                })
              }
            >
              <option value="pc">PC</option>
              <option value="ally">Ally</option>
              <option value="foe">Foe</option>
              <option value="object">Object</option>
            </select>
            {art.length > 0 && (
              <select
                aria-label="Token art"
                className={inputAuto}
                value={newToken.assetId}
                onChange={(e) =>
                  setNewToken({
                    ...newToken,
                    assetId: e.target.value,
                    name:
                      newToken.name ||
                      (art.find((a) => a.assetId === e.target.value)?.name ??
                        ""),
                  })
                }
              >
                <option value="">No art</option>
                {art.map((a) => (
                  <option key={a.assetId} value={a.assetId}>
                    {a.name} ({a.role})
                  </option>
                ))}
              </select>
            )}
            <button type="submit" className={small}>
              Add token
            </button>
          </form>
          <ul className="flex flex-col gap-1">
            {state.tokens.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setSelected(t.id)}
                  aria-current={selected === t.id}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${selected === t.id ? "bg-surface-2" : "hover:bg-surface-2"}`}
                >
                  <span
                    className="size-3 rounded-full"
                    style={{
                      background:
                        t.side === "foe"
                          ? "#b23a3a"
                          : t.side === "pc"
                            ? "#3b6fd1"
                            : t.side === "ally"
                              ? "#2f8f6a"
                              : "#8a7a5c",
                    }}
                  />
                  <span className="flex-1 truncate">{t.name}</span>
                  {t.hidden && (
                    <span className="text-xs text-muted">hidden</span>
                  )}
                </button>
              </li>
            ))}
            {!state.tokens.length && (
              <li className="text-sm text-muted">
                No tokens yet. Add one or place the combatants from the cockpit.
              </li>
            )}
          </ul>
          {sel && (
            <div
              className="flex flex-col gap-2 rounded-md border border-border p-3"
              aria-label={`Selected token ${sel.name}`}
            >
              <input
                className={input}
                aria-label="Selected token name"
                value={sel.name}
                onChange={(e) =>
                  dispatch({
                    type: "token-update",
                    id: sel.id,
                    patch: { name: e.target.value },
                  })
                }
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!sel.hidden}
                  onChange={(e) =>
                    dispatch({
                      type: "token-update",
                      id: sel.id,
                      patch: { hidden: e.target.checked },
                    })
                  }
                />
                Hidden from players
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={small}
                  onClick={() =>
                    dispatch({
                      type: "token-update",
                      id: sel.id,
                      patch: { cells: Math.min(4, sel.cells + 1) },
                    })
                  }
                >
                  Bigger
                </button>
                <button
                  type="button"
                  className={small}
                  onClick={() =>
                    dispatch({
                      type: "token-update",
                      id: sel.id,
                      patch: { cells: Math.max(1, sel.cells - 1) },
                    })
                  }
                >
                  Smaller
                </button>
                <button
                  type="button"
                  className={small}
                  onClick={() => {
                    dispatch({ type: "token-remove", id: sel.id });
                    setSelected(null);
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
          )}
        </section>

        <details className="group flex flex-col gap-3 border-t border-border pt-3">
          <summary className="cursor-pointer text-sm font-semibold">
            Map setup{" "}
            <span className="font-normal text-muted">(grid, size, where it fits)</span>
          </summary>
          <div className="mt-3 flex flex-col gap-4">
        <MapSizeSelect
          map={map}
          value={grid.scale}
          maps={maps}
          onParent={(parentId) =>
            api
              .saveMap({ mapId: map.id, parentId })
              .catch(() => setSaveState("error"))
          }
          onChange={(scale) => {
            const g = { ...grid, scale };
            setGrid(g);
            api
              .saveMap({ mapId: map.id, grid: g })
              .catch(() => setSaveState("error"));
          }}
        />

        <section aria-label="Grid" className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">Grid</h2>
          <div className="flex items-center gap-2 text-sm">
            <select
              aria-label="Grid type"
              className={inputAuto}
              value={grid.type}
              onChange={(e) => {
                const g = { ...grid, type: e.target.value as Grid["type"] };
                setGrid(g);
                api
                  .saveMap({ mapId: map.id, grid: g })
                  .catch(() => setSaveState("error"));
              }}
            >
              <option value="square">Squares</option>
              <option value="hex">Hexes</option>
              <option value="none">No grid</option>
            </select>
            <span className="text-xs text-muted">
              Use the Grid tool to fit it to the map. Lines drawn into the picture itself stay.
            </span>
          </div>
        </section>
          </div>
        </details>

      </aside>
    </div>
  );
}
