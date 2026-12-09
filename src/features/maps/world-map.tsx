"use client";

import { useWheelZoom } from "./use-wheel";
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as RPointerEvent,
} from "react";
import { buttonQuiet, input } from "@/components/ui/styles";
import { TvPairing } from "@/features/display/tv-pairing";
import { useDisplaySender } from "@/features/display/sender";
import { matchEntities, type SearchEntry } from "@/features/lore/search";
import { EntityTile, initials } from "@/features/lore/type-tone";
import type { MapRecord, MapsApi } from "./api";
import { MapSizeSelect } from "./map-size-select";
import { renderFogFrame } from "./fog-frame";
import type { Pt } from "./geometry";
import { newId } from "./state";
import {
  followPlace,
  LAYERS,
  PIN_ICONS,
  pathMiles,
  placePin,
  travelDays,
  tvFeatures,
  type Feature,
  type Layer,
} from "./world";

type Tool =
  "select" | "pin" | "region" | "route" | "party" | "measure" | "scale";
type View = { x: number; y: number; w: number; h: number };

const TOOLS: { key: Tool; label: string; hint: string }[] = [
  {
    key: "select",
    label: "Select",
    hint: "Click a pin or shape to edit it; drag to pan; scroll or pinch to zoom",
  },
  { key: "pin", label: "Pin", hint: "Click to drop a pin" },
  {
    key: "region",
    label: "Region",
    hint: "Click corners; click the first corner or press Enter to finish",
  },
  {
    key: "route",
    label: "Route",
    hint: "Click along the road; press Enter or double-click to finish",
  },
  {
    key: "party",
    label: "Party",
    hint: "Click where the party is now; their path is kept. Click a place pin to make it the current place",
  },
  {
    key: "measure",
    label: "Ruler",
    hint: "Click points along a path to measure distance and travel time",
  },
  {
    key: "scale",
    label: "Scale",
    hint: "Drag across a known distance, then type its length in miles",
  },
];

const chip = (on: boolean) =>
  `inline-flex min-h-10 shrink-0 items-center rounded-md border px-3 text-sm font-medium ${on ? "border-accent bg-accent text-accent-text" : "border-border bg-surface text-text hover:bg-surface-2"}`;
const small = buttonQuiet.replace("px-4", "px-3");
const pts = (p: Pt[]) => p.map((q) => `${q.x},${q.y}`).join(" ");

// Draw order: regions under routes, then the party, with pins on top so they stay clickable.
const DRAW_ORDER: Record<Feature["kind"], number> = {
  region: 0,
  route: 1,
  party: 2,
  pin: 3,
};

/** Pins, regions, routes and the party marker, drawn the same on the DM map and the TV. */
export function FeatureShapes({
  features,
  unit,
  selected,
  labels = true,
}: {
  features: Feature[];
  unit: number;
  selected?: string | null;
  labels?: boolean;
}) {
  return (
    <>
      {[...features]
        .sort((a, b) => DRAW_ORDER[a.kind] - DRAW_ORDER[b.kind])
        .map((f) => {
          const sel = selected === f.id;
          const dim = f.visibility === "dm" ? 0.75 : 1;
          if (f.kind === "region")
            return (
              <g
                key={f.id}
                data-feature={f.id}
                role="img"
                aria-label={`Region ${f.label}`}
                opacity={dim}
              >
                <polygon
                  points={pts(f.points)}
                  fill={f.color}
                  fillOpacity={0.25}
                  stroke={f.color}
                  strokeWidth={unit * (sel ? 0.5 : 0.25)}
                />
                {labels && (
                  <text
                    x={f.points.reduce((a, p) => a + p.x, 0) / f.points.length}
                    y={f.points.reduce((a, p) => a + p.y, 0) / f.points.length}
                    textAnchor="middle"
                    fontSize={unit * 3.2}
                    fontWeight={600}
                    fill="#fff"
                    stroke="#000"
                    strokeWidth={unit * 0.6}
                    paintOrder="stroke"
                    letterSpacing={unit * 0.3}
                  >
                    {f.label.toUpperCase()}
                  </text>
                )}
              </g>
            );
          if (f.kind === "route")
            return (
              <g
                key={f.id}
                data-feature={f.id}
                role="img"
                aria-label={`Route ${f.label}`}
                opacity={dim}
              >
                <polyline
                  points={pts(f.points)}
                  fill="none"
                  stroke={f.color}
                  strokeWidth={unit * (sel ? 1 : 0.7)}
                  strokeDasharray={`${unit * 2} ${unit * 1.2}`}
                  strokeLinecap="round"
                />
              </g>
            );
          if (f.kind === "party")
            return (
              <g key={f.id} data-feature={f.id} role="img" aria-label="Party">
                {f.trail.length > 0 && (
                  <polyline
                    points={pts([...f.trail, f.at])}
                    pointerEvents="none"
                    fill="none"
                    stroke="#4a9eff"
                    strokeWidth={unit * 0.35}
                    strokeDasharray={`${unit * 0.6} ${unit * 0.6}`}
                  />
                )}
                <circle
                  cx={f.at.x}
                  cy={f.at.y}
                  r={unit * 2.4}
                  fill="#4a9eff"
                  stroke="#fff"
                  strokeWidth={unit * 0.5}
                />
                <text
                  x={f.at.x}
                  y={f.at.y}
                  dy="0.35em"
                  textAnchor="middle"
                  fontSize={unit * 2.4}
                  fill="#fff"
                  fontWeight={700}
                >
                  P
                </text>
              </g>
            );
          return (
            <g
              key={f.id}
              data-feature={f.id}
              role="img"
              aria-label={`Pin ${f.label}`}
              opacity={dim}
              className="cursor-pointer"
            >
              {sel && (
                <circle
                  cx={f.at.x}
                  cy={f.at.y}
                  r={unit * 4}
                  fill="none"
                  stroke="#fff"
                  strokeWidth={unit * 0.25}
                  strokeDasharray={`${unit * 0.5} ${unit * 0.4}`}
                />
              )}
              <circle
                cx={f.at.x}
                cy={f.at.y}
                r={unit * 2.6}
                fill={f.color}
                stroke="#fff"
                strokeWidth={unit * 0.5}
              />
              <text
                x={f.at.x}
                y={f.at.y}
                dy="0.35em"
                textAnchor="middle"
                fontSize={unit * 2.6}
                fill="#fff"
              >
                {f.icon}
              </text>
              {labels && (
                <text
                  x={f.at.x}
                  y={f.at.y + unit * 5.6}
                  textAnchor="middle"
                  fontSize={unit * 2.8}
                  fontWeight={600}
                  fill="#fff"
                  stroke="#000"
                  strokeWidth={unit * 0.6}
                  paintOrder="stroke"
                >
                  {f.label}
                </text>
              )}
            </g>
          );
        })}
    </>
  );
}

/**
 * World and region maps (F-08.01): pins linked to lore, regions, travel routes, nested maps,
 * layers, per-pin visibility, a ruler with travel time, and the party's position.
 */
export function WorldMapWorkspace({
  api,
  map,
  maps,
  index,
  worldHref,
  mapHref,
  backHref,
  backLabel = "Maps",
  partyPlace,
}: {
  api: MapsApi;
  map: MapRecord;
  maps: { id: string; name: string }[];
  index: SearchEntry[];
  worldHref: (entityId: string) => string;
  mapHref: (mapId: string) => string;
  backHref: string;
  /** "Run" when the map was opened from a session. */
  backLabel?: string;
  /** The campaign's current place: the party marker follows it, and dropping it on a linked pin sets it. */
  partyPlace?: {
    placeId: string | null;
    campaignName?: string;
    onMove?: (placeId: string) => void;
  };
}) {
  const image = map.image!;
  const [initial] = useState(() =>
    followPlace(map.features, partyPlace?.placeId),
  );
  const [features, setFeatures] = useState<Feature[]>(initial);
  const [scale, setScale] = useState(map.grid.milesPer100px ?? 0);
  const [size, setSize] = useState(map.grid.scale);
  const [tool, setTool] = useState<Tool>("select");
  const [draft, setDraft] = useState<Pt[]>([]);
  const [hover, setHover] = useState<Pt | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [layers, setLayers] = useState<Set<Layer>>(
    new Set(LAYERS.map((l) => l.key)),
  );
  const [view, setView] = useState<View>({
    x: 0,
    y: 0,
    w: image.width,
    h: image.height,
  });
  const [live, setLive] = useState(false);
  const [scaleDraft, setScaleDraft] = useState<{
    a: Pt;
    b: Pt;
    miles: string;
  } | null>(null);
  const [find, setFind] = useState("");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">(
    "saved",
  );
  // Full window: the map covers the app shell and the side panel (Verdigris Map B).
  const [full, setFull] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const pan = useRef<{ x: number; y: number; view: View } | null>(null);
  // Skip the first autosave unless following the current place just moved the marker.
  const first = useRef(initial === map.features);
  const img = useRef<HTMLImageElement | null>(null);
  const tv = useDisplaySender();
  const [boxW, setBoxW] = useState(800);
  // Pins keep a steady on-screen size (about 4 screen px per unit) at any zoom and on phones.
  const unit = (view.w / boxW) * 4;
  const shown = features.filter((f) => layers.has(f.layer));
  const sel = features.find((f) => f.id === selected) ?? null;

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxW(Math.max(200, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.src = image.src;
    el.decode()
      .then(() => (img.current = el))
      .catch(() => {});
  }, [image.src]);

  // Autosave pins and shapes.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      setSaveState("saving");
      api.saveMap({ mapId: map.id, features }).then(
        () => setSaveState("saved"),
        () => setSaveState("error"),
      );
    }, 700);
    return () => clearTimeout(t);
  }, [features, api, map.id]);

  // TV: the plain map image once, then party-visible features as small messages.
  const [frameId, setFrameId] = useState(0);
  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    (async () => {
      const source = img.current;
      if (!source) return;
      const f = await renderFogFrame(
        source,
        image,
        { enabled: false, ops: [] },
        map.grid,
        false,
      ).catch(() => null);
      if (!f || cancelled) return;
      const id = Date.now();
      tv.frame({ mapId: map.id, frame: id, ...f });
      setFrameId(id);
    })();
    return () => {
      cancelled = true;
    };
  }, [live, image, map.id, map.grid, tv]);
  useEffect(() => {
    if (!live || !frameId) return;
    tv.show({
      mode: "map",
      mapId: map.id,
      frame: frameId,
      width: image.width,
      height: image.height,
      grid: { ...map.grid, type: "none" },
      tokens: [],
      features: tvFeatures(features, layers),
    });
  }, [live, frameId, features, layers, tv, map.id, map.grid, image]);

  const toMap = (cx: number, cy: number): Pt => {
    const m = svg.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  useWheelZoom(svg, (e) => {
              const p = toMap(e.clientX, e.clientY);
              const k = e.deltaY > 0 ? 1.15 : 1 / 1.15;
              const w = Math.min(
                image.width * 3,
                Math.max(image.width / 40, view.w * k),
              );
              const h = (w / view.w) * view.h;
              setView({
                x: p.x - ((p.x - view.x) * w) / view.w,
                y: p.y - ((p.y - view.y) * h) / view.h,
                w,
                h,
              });
              });

  const add = (f: Feature) => {
    setFeatures((all) => [...all, f]);
    setSelected(f.id);
  };
  const update = (id: string, patch: Partial<Feature>) =>
    setFeatures((all) =>
      all.map((f) => (f.id === id ? ({ ...f, ...patch } as Feature) : f)),
    );

  function finish() {
    if (tool === "region" && draft.length >= 3)
      add({
        id: newId("r"),
        kind: "region",
        points: draft,
        label: "New region",
        color: "#c9a227",
        layer: "political",
        visibility: "party",
      });
    if (tool === "route" && draft.length >= 2)
      add({
        id: newId("w"),
        kind: "route",
        points: draft,
        label: "New route",
        color: "#e8d9b0",
        layer: "travel",
        visibility: "party",
      });
    if (tool !== "measure") setDraft([]);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "Enter") finish();
      if (e.key === "Escape") {
        if (!draft.length && full) setFull(false);
        setDraft([]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function down(e: RPointerEvent<SVGSVGElement>) {
    const p = toMap(e.clientX, e.clientY);
    const hit = (e.target as Element)
      .closest("[data-feature]")
      ?.getAttribute("data-feature");
    if (tool === "select") {
      if (hit) setSelected(hit);
      else {
        setSelected(null);
        e.currentTarget.setPointerCapture(e.pointerId);
        pan.current = { x: e.clientX, y: e.clientY, view };
      }
      return;
    }
    if (tool === "pin")
      add({
        id: newId("p"),
        kind: "pin",
        at: p,
        label: "New place",
        color: "#b23a3a",
        icon: "●",
        layer: "places",
        visibility: "party",
      });
    if (tool === "party") {
      // Dropped on a pin linked to a place: snap to it and make it the campaign's current place.
      const target = placePin(features, hit);
      if (target?.entityId) partyPlace?.onMove?.(target.entityId);
      if (target) {
        const next = followPlace(features, target.entityId);
        if (next !== features) setFeatures(next);
        return;
      }
      const cur = features.find((f) => f.kind === "party");
      if (cur && cur.kind === "party")
        update(cur.id, { at: p, trail: [...cur.trail, cur.at].slice(-200) });
      else
        add({
          id: newId("y"),
          kind: "party",
          at: p,
          trail: [],
          label: "Party",
          color: "#4a9eff",
          layer: "party",
          visibility: "party",
        });
    }
    if (tool === "region" || tool === "route" || tool === "measure") {
      const f = draft[0];
      if (
        tool === "region" &&
        f &&
        draft.length >= 3 &&
        Math.hypot(p.x - f.x, p.y - f.y) < unit * 2
      )
        finish();
      else setDraft((d) => [...d, p]);
    }
    if (tool === "scale") {
      e.currentTarget.setPointerCapture(e.pointerId);
      setScaleDraft({ a: p, b: p, miles: "" });
    }
  }

  function move(e: RPointerEvent<SVGSVGElement>) {
    const p = toMap(e.clientX, e.clientY);
    setHover(p);
    if (pan.current && svg.current) {
      const k = pan.current.view.w / svg.current.clientWidth;
      setView({
        ...pan.current.view,
        x: pan.current.view.x - (e.clientX - pan.current.x) * k,
        y: pan.current.view.y - (e.clientY - pan.current.y) * k,
      });
    }
    if (scaleDraft && e.buttons) setScaleDraft({ ...scaleDraft, b: p });
  }

  const measured =
    draft.length >= 1 && tool === "measure"
      ? [...draft, ...(hover ? [hover] : [])]
      : [];
  const miles = scale && measured.length >= 2 ? pathMiles(measured, scale) : 0;
  const days = travelDays(miles);
  const hits = find ? matchEntities(index, find, 6) : [];
  const linked = sel?.entityId
    ? index.find((e) => e.id === sel.entityId)
    : undefined;
  const child =
    sel?.kind === "pin" && sel.childMapId
      ? maps.find((m) => m.id === sel.childMapId)
      : undefined;

  return (
    <div
      className={
        full
          ? "fixed inset-0 z-50 flex flex-col bg-bg"
          : "flex min-h-0 flex-1 flex-col lg:flex-row"
      }
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div
          className="flex items-center gap-2 overflow-x-auto border-b border-border bg-surface px-3 py-2"
          role="toolbar"
          aria-label="World map tools"
        >
          <Link
            href={backHref}
            className="mr-1 shrink-0 text-sm text-muted hover:text-text"
          >
            ← {backLabel}
          </Link>
          <h1 className="mr-2 shrink-0 truncate text-sm font-semibold">
            {map.name}
          </h1>
          {TOOLS.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={tool === t.key}
              className={chip(tool === t.key)}
              onClick={() => {
                setTool(t.key);
                setDraft([]);
              }}
            >
              {t.label}
            </button>
          ))}
          <span
            className="ml-auto shrink-0 pl-2 text-xs text-muted"
            role="status"
          >
            {saveState === "saving"
              ? "Saving…"
              : saveState === "error"
                ? "Not saved"
                : "Saved"}
          </span>
          <button
            type="button"
            aria-pressed={full}
            className={`${chip(false)} ml-1`}
            onClick={() => setFull((f) => !f)}
            title={
              full
                ? "Back to the map with its side panel (Esc)"
                : "Fill the window with the map"
            }
          >
            {full ? "Exit full window" : "Full window"}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-b border-border bg-surface-2 px-3 py-1.5 text-xs text-muted">
          <span>{TOOLS.find((t) => t.key === tool)?.hint}</span>
          {tool === "measure" && measured.length >= 2 && (
            <span
              role="status"
              aria-label="Distance"
              className="font-medium text-text"
            >
              {scale
                ? `${Math.round(miles)} miles · ${days.foot} days on foot · ${days.fast} at a fast pace · ${days.ship} by ship`
                : "Set the scale first (Scale tool)"}
            </span>
          )}
          {scaleDraft &&
            Math.hypot(
              scaleDraft.b.x - scaleDraft.a.x,
              scaleDraft.b.y - scaleDraft.a.y,
            ) > 5 && (
              <form
                className="flex items-center gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  const m = Number(scaleDraft.miles);
                  if (!(m > 0)) return;
                  const px = Math.hypot(
                    scaleDraft.b.x - scaleDraft.a.x,
                    scaleDraft.b.y - scaleDraft.a.y,
                  );
                  const s = (m / px) * 100;
                  setScale(s);
                  setScaleDraft(null);
                  setTool("measure");
                  api
                    .saveMap({
                      mapId: map.id,
                      grid: { ...map.grid, scale: size, milesPer100px: s },
                    })
                    .catch(() => setSaveState("error"));
                }}
              >
                <label>
                  That line is{" "}
                  <input
                    aria-label="Miles"
                    type="number"
                    min={0.1}
                    step="any"
                    autoFocus
                    className="w-20 rounded border border-border bg-surface px-1 py-1"
                    value={scaleDraft.miles}
                    onChange={(e) =>
                      setScaleDraft({ ...scaleDraft, miles: e.target.value })
                    }
                  />{" "}
                  miles
                </label>
                <button type="submit" className={chip(true)}>
                  Set scale
                </button>
              </form>
            )}
        </div>
        <div
          className={`relative ${full ? "min-h-0 flex-1" : "h-[62vh] min-h-80 lg:h-[calc(100dvh-9rem)]"}`}
        >
          <svg
            ref={svg}
            role="application"
            aria-label="World map"
            viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
            className={`size-full touch-none select-none bg-[#0b0a09] ${tool === "select" ? "cursor-grab" : "cursor-crosshair"}`}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={() => (pan.current = null)}
            onDoubleClick={() => tool === "route" && finish()}
          >
            <image
              href={image.src}
              width={image.width}
              height={image.height}
              preserveAspectRatio="none"
            />
            <FeatureShapes features={shown} unit={unit} selected={selected} />
            {draft.length > 0 && tool !== "measure" && (
              <polyline
                points={pts([...draft, ...(hover ? [hover] : [])])}
                fill={tool === "region" ? "rgba(201,162,39,0.2)" : "none"}
                stroke="#f2c14e"
                strokeWidth={unit * 0.3}
              />
            )}
            {measured.length >= 2 && (
              <polyline
                points={pts(measured)}
                fill="none"
                stroke="#f2c14e"
                strokeWidth={unit * 0.35}
                strokeDasharray={`${unit} ${unit * 0.6}`}
                pointerEvents="none"
              />
            )}
            {scaleDraft && (
              <line
                x1={scaleDraft.a.x}
                y1={scaleDraft.a.y}
                x2={scaleDraft.b.x}
                y2={scaleDraft.b.y}
                stroke="#5aa0ff"
                strokeWidth={unit * 0.4}
              />
            )}
          </svg>
          {full && sel && (
            <section
              aria-label={`About ${sel.label}`}
              className="absolute inset-x-3 bottom-3 flex max-w-md flex-col gap-1 rounded-lg border border-border bg-surface p-4 shadow-lg sm:inset-x-auto sm:left-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="eyebrow">
                    {linked
                      ? linked.type
                      : sel.kind === "pin"
                        ? "Pin"
                        : sel.kind}
                  </p>
                  <h2 className="truncate text-lg font-semibold">
                    {linked?.name ?? sel.label}
                  </h2>
                </div>
                <span className="flex shrink-0 gap-2">
                  {linked && (
                    <Link
                      href={worldHref(linked.id)}
                      className={`${chip(true)} min-h-9`}
                    >
                      Open page
                    </Link>
                  )}
                  <button
                    type="button"
                    aria-label="Close"
                    className={`${chip(false)} min-h-9`}
                    onClick={() => setSelected(null)}
                  >
                    ×
                  </button>
                </span>
              </div>
              {linked?.summary && (
                <p className="text-sm text-muted">{linked.summary}</p>
              )}
              {child && (
                <Link href={mapHref(child.id)} className="text-sm underline">
                  Open {child.name} →
                </Link>
              )}
            </section>
          )}
        </div>
      </div>

      <aside
        className={`${full ? "hidden" : "flex"} w-full shrink-0 flex-col gap-5 overflow-y-auto border-t border-border bg-surface p-4 lg:w-80 lg:border-t-0 lg:border-l`}
      >
        {sel && (linked || child) && (
          <section
            aria-label={`About ${sel.label}`}
            className="flex flex-col gap-2 rounded-lg border border-accent/60 bg-accent-soft/40 p-3"
          >
            <div className="flex items-center gap-3">
              <EntityTile
                type={linked?.type ?? "location"}
                name={linked?.name ?? sel.label}
              />
              <div className="min-w-0">
                <p className="eyebrow">{linked?.type ?? "Pin"}</p>
                <h2 className="truncate text-base font-semibold">
                  {linked?.name ?? sel.label}
                </h2>
              </div>
            </div>
            {linked?.summary && <p className="text-sm">{linked.summary}</p>}
            <div className="flex flex-wrap gap-2">
              {linked && (
                <Link href={worldHref(linked.id)} className={chip(true)}>
                  Open page
                </Link>
              )}
              {child && (
                <Link href={mapHref(child.id)} className={chip(false)}>
                  Open {child.name}
                </Link>
              )}
            </div>
          </section>
        )}
        {sel && (
          <button
            type="button"
            className="eyebrow self-start hover:text-text"
            onClick={() => setSelected(null)}
          >
            ← All pins
          </button>
        )}
        {sel ? (
          <details
            open={!linked}
            className="group rounded-md border border-border"
          >
            <summary className="cursor-pointer px-3 py-2 text-sm font-semibold select-none">
              Edit {sel.kind === "pin" ? "pin" : sel.kind}
            </summary>
            <section
              aria-label={`Edit ${sel.label}`}
              className="flex flex-col gap-2 border-t border-border p-3"
            >
              <input
                className={input}
                aria-label="Label"
                value={sel.label}
                onChange={(e) => update(sel.id, { label: e.target.value })}
              />
              {sel.kind === "pin" && (
                <div
                  role="group"
                  aria-label="Icon"
                  className="flex flex-wrap gap-1"
                >
                  {PIN_ICONS.map((i) => (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={sel.icon === i}
                      onClick={() => update(sel.id, { icon: i })}
                      className={`size-9 rounded border ${sel.icon === i ? "border-accent bg-accent-soft" : "border-border"}`}
                    >
                      {i}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Color"
                  value={sel.color}
                  onChange={(e) => update(sel.id, { color: e.target.value })}
                  className="h-9 w-12 rounded border border-border"
                />
                <select
                  aria-label="Layer"
                  className={input.replace("w-full", "w-auto")}
                  value={sel.layer}
                  onChange={(e) =>
                    update(sel.id, { layer: e.target.value as Layer })
                  }
                >
                  {LAYERS.map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
              <select
                aria-label="Who can see it"
                className={input}
                value={sel.visibility}
                onChange={(e) =>
                  update(sel.id, {
                    visibility: e.target.value as "dm" | "party",
                  })
                }
              >
                <option value="party">Players can see</option>
                <option value="dm">DM only</option>
              </select>
              {sel.entityId ? (
                <p className="flex items-center justify-between text-sm">
                  <Link className="underline" href={worldHref(sel.entityId)}>
                    Open{" "}
                    {index.find((e) => e.id === sel.entityId)?.name ??
                      "linked lore"}
                  </Link>
                  <button
                    type="button"
                    className="text-xs text-muted"
                    onClick={() => update(sel.id, { entityId: undefined })}
                  >
                    Unlink
                  </button>
                </p>
              ) : (
                <>
                  <input
                    className={input}
                    aria-label="Link to lore"
                    placeholder="Link to a place, faction…"
                    value={find}
                    onChange={(e) => setFind(e.target.value)}
                  />
                  {hits.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      className="rounded px-2 py-1 text-left text-sm hover:bg-surface-2"
                      onClick={() => {
                        update(sel.id, {
                          entityId: h.id,
                          label: sel.label.startsWith("New ")
                            ? h.name
                            : sel.label,
                        });
                        setFind("");
                      }}
                    >
                      {h.name}{" "}
                      <span className="text-xs text-muted">{h.type}</span>
                    </button>
                  ))}
                </>
              )}
              {sel.kind === "pin" && (
                <label className="text-xs text-muted">
                  Opens map
                  <select
                    className={input}
                    value={sel.childMapId ?? ""}
                    onChange={(e) =>
                      update(sel.id, {
                        childMapId: e.target.value || undefined,
                      })
                    }
                  >
                    <option value="">None</option>
                    {maps
                      .filter((m) => m.id !== map.id)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {sel.kind === "pin" && sel.childMapId && (
                <Link
                  className="text-sm underline"
                  href={mapHref(sel.childMapId)}
                >
                  Open{" "}
                  {maps.find((m) => m.id === sel.childMapId)?.name ?? "map"} →
                </Link>
              )}
              {(sel.kind === "route" || sel.kind === "party") && scale > 0 && (
                <p className="text-xs text-muted">
                  {(() => {
                    const m = pathMiles(
                      sel.kind === "route"
                        ? sel.points
                        : [...sel.trail, sel.at],
                      scale,
                    );
                    const d = travelDays(m);
                    return `${Math.round(m)} miles · ${d.foot} days on foot`;
                  })()}
                </p>
              )}
              <button
                type="button"
                className={`${small} text-bad`}
                onClick={() => {
                  setFeatures((all) => all.filter((f) => f.id !== sel.id));
                  setSelected(null);
                }}
              >
                Delete
              </button>
            </section>
          </details>
        ) : (
          <section
            aria-label="Places on this map"
            className="flex flex-col gap-1"
          >
            <h2 className="eyebrow">On this map</h2>
            {!features.length && (
              <p className="text-xs text-muted">
                Drop pins on cities and dungeons, draw regions for kingdoms, and
                trace the roads.
              </p>
            )}
            {features.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelected(f.id)}
                className="flex min-h-9 items-center gap-2 rounded-md px-2 py-1 text-left text-sm hover:bg-surface-2"
              >
                <span
                  className="grid size-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold text-white"
                  style={{ background: f.color }}
                  aria-hidden
                >
                  {f.kind === "pin" ? initials(f.label) : ""}
                </span>
                <span className="flex-1 truncate">{f.label}</span>
                {f.visibility === "dm" && (
                  <span className="text-xs text-muted">DM</span>
                )}
              </button>
            ))}
          </section>
        )}
        <section aria-label="On the TV" className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">On the TV</h2>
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
          <TvPairing />
          <p className="text-xs text-muted">
            Only pins and shapes set to “Players can see” go to the TV. The DM
            secrets layer never does.
          </p>
        </section>

        <MapSizeSelect
          map={map}
          value={size}
          maps={maps}
          onParent={(parentId) =>
            api
              .saveMap({ mapId: map.id, parentId })
              .catch(() => setSaveState("error"))
          }
          onChange={(v) => {
            setSize(v);
            api
              .saveMap({
                mapId: map.id,
                grid: { ...map.grid, scale: v, milesPer100px: scale || undefined },
              })
              .catch(() => setSaveState("error"));
          }}
        />

        <section aria-label="Layers" className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold">Layers</h2>
          {LAYERS.map((l) => (
            <label key={l.key} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={layers.has(l.key)}
                onChange={(e) =>
                  setLayers((s) => {
                    const n = new Set(s);
                    if (e.target.checked) n.add(l.key);
                    else n.delete(l.key);
                    return n;
                  })
                }
              />
              {l.label}{" "}
              <span className="text-xs text-muted">
                {features.filter((f) => f.layer === l.key).length}
              </span>
            </label>
          ))}
          <p className="text-xs text-muted">
            {scale
              ? `Scale: ${scale.toFixed(1)} miles per 100 px`
              : "No scale yet. Use the Scale tool once."}
          </p>
        </section>
      </aside>
    </div>
  );
}
