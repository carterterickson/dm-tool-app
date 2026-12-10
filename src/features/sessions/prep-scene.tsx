"use client";

// Prep's "Sections and map" part (Carter's picks on #400, Dec 8): split a block's place into
// sections, write what the players see in each, add cards for the NPCs, creatures and objects there,
// and lay out a small top-down map. The map is edited by dragging; arrow keys nudge the picked item.

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { buttonQuiet, input as inputCls, select, textarea } from "@/components/ui/styles";
import { SceneMap, itemKey, type MapItem } from "@/features/blocks/scene-map";
import {
  AREA_KINDS,
  GROUNDS,
  KIND_LABEL,
  MAP_H,
  MAP_W,
  MAX_SECTIONS,
  MAX_THINGS,
  THING_KINDS,
  THING_KIND_LABEL,
  newFeature,
  nextSpot,
  readScene,
  writeScene,
  type FeatureKind,
  type Ground,
  type Scene,
  type Section,
  type Thing,
  type ThingKind,
} from "@/features/blocks/scene";
import type { SceneDraftInput, SceneDraftResult } from "@/features/blocks/scene-ai";
import type { SearchEntry } from "@/features/lore/search";

const GROUND_LABEL: Record<Ground, string> = { grass: "Grass", dirt: "Dirt", stone: "Stone or cobbles", wood: "Wooden floor", sand: "Sand", snow: "Snow", cave: "Cave or dungeon" };
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const PEOPLE_TYPES = new Set(["npc", "monster", "creature", "pc"]);

/** The wiki entry a card's name matches, so Run can open it. */
function linkTo(t: Thing, index: SearchEntry[]): Thing {
  const name = t.name.trim().toLowerCase();
  const hit = name ? index.find((e) => e.name.toLowerCase() === name && (t.kind === "object" ? !PEOPLE_TYPES.has(e.type) : PEOPLE_TYPES.has(e.type))) : undefined;
  const { id: _old, ...rest } = t;
  void _old;
  return hit ? { ...rest, id: hit.id } : rest;
}

export function ScenePart({
  value,
  onSave,
  index,
  blockName,
  draft,
  draftInput,
}: {
  value: string | undefined;
  onSave: (text: string) => void;
  index: SearchEntry[];
  blockName: string;
  /** The AI draft call; absent when AI is off. */
  draft?: (i: SceneDraftInput) => Promise<SceneDraftResult>;
  draftInput: () => SceneDraftInput;
}) {
  const [scene, setSceneState] = useState<Scene>(() => readScene(value));
  const [sel, setSel] = useState<MapItem | null>(null);
  const [open, setOpen] = useState(0);
  const [ai, setAi] = useState<{ busy: boolean; error: string; pending?: Scene }>({ busy: false, error: "" });
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ item: MapItem; dx: number; dy: number; id: number } | null>(null);
  const latest = useRef(scene);
  const saved = useRef(writeScene(readScene(value)));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const save = useRef(onSave);
  useEffect(() => {
    save.current = onSave;
  });
  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const t = writeScene(latest.current);
    if (t !== saved.current) {
      saved.current = t;
      save.current(t);
    }
  };
  // Save on leave.
  useEffect(() => () => flush(), []);
  const set = (next: Scene, now = false) => {
    latest.current = next;
    setSceneState(next);
    if (timer.current) clearTimeout(timer.current);
    if (now) flush();
    else timer.current = setTimeout(flush, 700);
  };

  // ── map editing ────────────────────────────────────────────────────────────────────────────────
  const toMap = (e: { clientX: number; clientY: number }) => {
    const s = svg.current;
    const m = s?.getScreenCTM();
    if (!s || !m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const posOf = (sc: Scene, it: MapItem): [number, number] | null => {
    if (it.t === "f") return sc.features[it.i] ? [sc.features[it.i].x, sc.features[it.i].y] : null;
    if (it.t === "s") return sc.sections[it.i] ? [sc.sections[it.i].x, sc.sections[it.i].y] : null;
    return sc.sections[it.i]?.things[it.j ?? 0]?.at ?? null;
  };
  const moveTo = (sc: Scene, it: MapItem, x: number, y: number): Scene => {
    const nx = Math.round(clamp(x, 0, MAP_W) * 10) / 10;
    const ny = Math.round(clamp(y, 0, MAP_H) * 10) / 10;
    if (it.t === "f") return { ...sc, features: sc.features.map((f, i) => (i === it.i ? { ...f, x: nx, y: ny } : f)) };
    if (it.t === "s") return { ...sc, sections: sc.sections.map((s, i) => (i === it.i ? { ...s, x: nx, y: ny } : s)) };
    return { ...sc, sections: sc.sections.map((s, i) => (i === it.i ? { ...s, things: s.things.map((t, j) => (j === it.j ? { ...t, at: [nx, ny] as [number, number] } : t)) } : s)) };
  };
  const grab = (item: MapItem, e: ReactPointerEvent<SVGGElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setSel(item);
    if (item.t !== "f") setOpen(item.i);
    const at = posOf(latest.current, item);
    if (!at) return;
    const p = toMap(e);
    drag.current = { item, dx: at[0] - p.x, dy: at[1] - p.y, id: e.pointerId };
    svg.current?.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const p = toMap(e);
    const next = moveTo(latest.current, d.item, p.x + d.dx, p.y + d.dy);
    latest.current = next;
    setSceneState(next);
  };
  const onUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!drag.current) return;
    drag.current = null;
    svg.current?.releasePointerCapture?.(e.pointerId);
    set(latest.current);
  };
  const nudge = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!sel) return;
    const step = e.shiftKey ? 10 : 2;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (d) {
      const at = posOf(latest.current, sel);
      if (!at) return;
      e.preventDefault();
      set(moveTo(latest.current, sel, at[0] + d[0], at[1] + d[1]));
    } else if ((e.key === "Delete" || e.key === "Backspace") && sel.t === "f") {
      e.preventDefault();
      removeFeature(sel.i);
    }
  };
  const selKey = sel ? itemKey(sel) : null;
  const selFeature = sel?.t === "f" ? scene.features[sel.i] : undefined;
  const editFeature = (patch: Partial<{ w: number; h: number; r: number }>) => {
    if (sel?.t !== "f") return;
    set({ ...scene, features: scene.features.map((f, i) => (i === sel.i ? { ...f, ...patch } : f)) });
  };
  const removeFeature = (i: number) => {
    set({ ...latest.current, features: latest.current.features.filter((_, k) => k !== i) }, true);
    setSel(null);
  };
  const addFeature = (k: FeatureKind) => {
    const n = scene.features.length;
    const f = newFeature(k, MAP_W / 2 + ((n * 7) % 30) - 15, MAP_H / 2 + ((n * 5) % 20) - 10);
    set({ ...scene, features: [...scene.features, f] }, true);
    setSel({ t: "f", i: n });
  };

  // ── sections ───────────────────────────────────────────────────────────────────────────────────
  const editSection = (i: number, patch: Partial<Section>) => set({ ...scene, sections: scene.sections.map((s, k) => (k === i ? { ...s, ...patch } : s)) });
  const editThing = (i: number, j: number, patch: Partial<Thing>, now = false) =>
    set({ ...scene, sections: scene.sections.map((s, k) => (k === i ? { ...s, things: s.things.map((t, m) => (m === j ? { ...t, ...patch } : t)) } : s)) }, now);
  const addSection = () => {
    if (scene.sections.length >= MAX_SECTIONS) return;
    const [x, y] = nextSpot(scene);
    set({ ...scene, sections: [...scene.sections, { name: `Section ${scene.sections.length + 1}`, x, y, seen: "", things: [] }] }, true);
    setOpen(scene.sections.length);
  };
  const moveSection = (i: number, by: -1 | 1) => {
    const list = [...scene.sections];
    const [s] = list.splice(i, 1);
    list.splice(i + by, 0, s);
    set({ ...scene, sections: list }, true);
    setOpen(i + by);
    setSel(null);
  };
  const removeSection = (i: number) => {
    set({ ...scene, sections: scene.sections.filter((_, k) => k !== i) }, true);
    setOpen(Math.max(0, i - 1));
    setSel(null);
  };

  const runDraft = async () => {
    if (!draft) return;
    setAi({ busy: true, error: "" });
    const r = await draft(draftInput());
    if (!r.ok) return setAi({ busy: false, error: r.error });
    const linked = { ...r.scene, sections: r.scene.sections.map((s) => ({ ...s, things: s.things.map((t) => linkTo(t, index)) })) };
    if (!scene.sections.length && !scene.features.length) {
      set(linked, true);
      setOpen(0);
      return setAi({ busy: false, error: "" });
    }
    setAi({ busy: false, error: "", pending: linked });
  };

  const empty = !scene.sections.length && !scene.features.length;
  const draftButton = draft && (
    <button type="button" onClick={runDraft} disabled={ai.busy} className={`${buttonQuiet} gap-1.5`}>
      <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="currentColor">
        <path d="M8 1l1.6 4.4L14 7l-4.4 1.6L8 13l-1.6-4.4L2 7l4.4-1.6z" />
      </svg>
      {ai.busy ? "Drafting…" : empty ? "Draft sections and map" : "Draft again"}
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      {empty && (
        <div className="flex flex-col gap-2 rounded-lg bg-surface-2 p-3 text-sm">
          <p>Split {blockName} into 2 to 4 areas the party moves through. For each, write what the players can see, and add the people and things that are there. The map keeps them in the same place all night.</p>
          <div className="flex flex-wrap gap-2">
            {draftButton}
            <button type="button" onClick={addSection} className={buttonQuiet}>
              Start by hand
            </button>
          </div>
        </div>
      )}
      {ai.error && (
        <p role="alert" className="text-sm text-bad">
          {ai.error}
        </p>
      )}
      {ai.pending && (
        <section aria-label="AI draft" className="flex flex-col gap-2 rounded-lg border border-accent/40 p-3">
          <p className="text-sm font-medium">AI draft: {ai.pending.sections.map((s, i) => `${i + 1}. ${s.name}`).join(" · ")}</p>
          <div className="scene-map overflow-hidden rounded-md border border-border" style={{ background: `var(--m-g-${ai.pending.ground})` }}>
            <SceneMap scene={ai.pending} label="Drafted map" />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                set(ai.pending!, true);
                setSel(null);
                setOpen(0);
                setAi({ busy: false, error: "" });
              }}
              className="min-h-9 rounded-md bg-accent px-3 text-sm font-medium text-accent-text hover:opacity-90"
            >
              Use this draft
            </button>
            <button type="button" onClick={() => setAi({ busy: false, error: "" })} className={buttonQuiet}>
              Keep mine
            </button>
          </div>
        </section>
      )}

      {!empty && (
        <>
          <section aria-label="Map editor" className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h5 className="mr-auto text-sm font-semibold">Map</h5>
              {draftButton}
              <select aria-label="Ground" value={scene.ground} onChange={(e) => set({ ...scene, ground: e.target.value as Ground }, true)} className={`${select} h-9 w-auto! sm:text-sm`}>
                {GROUNDS.map((g) => (
                  <option key={g} value={g}>
                    {GROUND_LABEL[g]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Add to the map"
                value=""
                onChange={(e) => e.target.value && addFeature(e.target.value as FeatureKind)}
                className={`${select} h-9 w-auto! sm:text-sm`}
              >
                <option value="">Add to the map…</option>
                <optgroup label="Things">
                  {[...THING_KINDS].sort((a, b) => KIND_LABEL[a].localeCompare(KIND_LABEL[b])).map((k) => (
                    <option key={k} value={k}>
                      {KIND_LABEL[k]}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Areas">
                  {[...AREA_KINDS].sort((a, b) => KIND_LABEL[a].localeCompare(KIND_LABEL[b])).map((k) => (
                    <option key={k} value={k}>
                      {KIND_LABEL[k]}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
            <div
              tabIndex={0}
              onKeyDown={nudge}
              aria-label="Map. Drag anything to move it. Pick something, then use the arrow keys to nudge it."
              className="scene-map overflow-hidden rounded-lg border border-border outline-none focus-visible:ring-2 focus-visible:ring-accent"
              style={{ background: `var(--m-g-${scene.ground})` }}
              onPointerDown={(e) => e.target === svg.current?.firstChild && setSel(null)}
            >
              <SceneMap scene={scene} svgRef={svg} onGrab={grab} selected={selKey} active={open} label={`Map of ${blockName}`} />
              {/* The svg gets the moves while a drag is captured. */}
              <PointerBridge svg={svg} onMove={onMove} onUp={onUp} />
            </div>
            <div aria-live="polite" className="flex min-h-9 flex-wrap items-center gap-2 text-sm">
              {selFeature ? (
                <>
                  <span className="font-medium">{KIND_LABEL[selFeature.k]}</span>
                  <label className="flex items-center gap-1 text-muted">
                    Width
                    <input type="number" min={2} max={MAP_W} value={Math.round(selFeature.w)} onChange={(e) => editFeature({ w: clamp(Number(e.target.value) || 2, 2, MAP_W) })} className={`${inputCls} h-9 w-16`} />
                  </label>
                  <label className="flex items-center gap-1 text-muted">
                    Height
                    <input type="number" min={2} max={MAP_H} value={Math.round(selFeature.h)} onChange={(e) => editFeature({ h: clamp(Number(e.target.value) || 2, 2, MAP_H) })} className={`${inputCls} h-9 w-16`} />
                  </label>
                  <button type="button" onClick={() => editFeature({ r: (selFeature.r + 15) % 360 })} className={buttonQuiet}>
                    Turn
                  </button>
                  <button type="button" onClick={() => sel?.t === "f" && removeFeature(sel.i)} className={`${buttonQuiet} text-bad`}>
                    Remove
                  </button>
                </>
              ) : sel?.t === "s" ? (
                <span className="text-muted">Spot {sel.i + 1}: {scene.sections[sel.i]?.name}. Drag it onto the area it names.</span>
              ) : sel?.t === "th" ? (
                <span className="text-muted">{scene.sections[sel.i]?.things[sel.j ?? 0]?.name}. Drag to where they stand.</span>
              ) : (
                <span className="text-muted">Drag anything to move it. Pick something to resize, turn or remove it.</span>
              )}
            </div>
          </section>

          <section aria-label="Sections" className="flex flex-col gap-2">
            <h5 className="text-sm font-semibold">Sections</h5>
            <ol className="flex flex-col gap-2">
              {scene.sections.map((s, i) => (
                <li key={i} className={`rounded-lg border ${open === i ? "border-accent" : "border-border"}`}>
                  <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm">
                    <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${open === i ? "bg-lifeline text-lifeline-text" : "bg-surface-2"}`}>{i + 1}</span>
                    <b className="min-w-0 flex-1 truncate">{s.name || "Unnamed"}</b>
                    <span className="shrink-0 text-xs text-muted">{s.things.length ? s.things.map((t) => t.name).join(", ") : "nobody yet"}</span>
                  </button>
                  {open === i && (
                    <SectionEditor
                      s={s}
                      i={i}
                      count={scene.sections.length}
                      index={index}
                      onEdit={(patch) => editSection(i, patch)}
                      onThing={(j, patch, now) => editThing(i, j, patch, now)}
                      onAddThing={() => set({ ...scene, sections: scene.sections.map((x, k) => (k === i ? { ...x, things: [...x.things, { kind: "npc" as const, name: "", who: "", lines: [] }] } : x)) }, true)}
                      onRemoveThing={(j) => set({ ...scene, sections: scene.sections.map((x, k) => (k === i ? { ...x, things: x.things.filter((_, m) => m !== j) } : x)) }, true)}
                      onMove={(by) => moveSection(i, by)}
                      onRemove={() => removeSection(i)}
                      onBlur={flush}
                    />
                  )}
                </li>
              ))}
            </ol>
            {scene.sections.length < MAX_SECTIONS && (
              <button type="button" onClick={addSection} className={`${buttonQuiet} self-start`}>
                + Add a section
              </button>
            )}
          </section>
        </>
      )}
    </div>
  );
}

/** Pointer moves and releases on the captured svg, wired without re-rendering the map's props. */
function PointerBridge({ svg, onMove, onUp }: { svg: React.RefObject<SVGSVGElement | null>; onMove: (e: ReactPointerEvent<SVGSVGElement>) => void; onUp: (e: ReactPointerEvent<SVGSVGElement>) => void }) {
  const live = useRef({ onMove, onUp });
  useEffect(() => {
    live.current = { onMove, onUp };
  });
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const move = (e: PointerEvent) => live.current.onMove(e as unknown as ReactPointerEvent<SVGSVGElement>);
    const up = (e: PointerEvent) => live.current.onUp(e as unknown as ReactPointerEvent<SVGSVGElement>);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, [svg]);
  return null;
}

function SectionEditor({
  s,
  i,
  count,
  index,
  onEdit,
  onThing,
  onAddThing,
  onRemoveThing,
  onMove,
  onRemove,
  onBlur,
}: {
  s: Section;
  i: number;
  count: number;
  index: SearchEntry[];
  onEdit: (patch: Partial<Section>) => void;
  onThing: (j: number, patch: Partial<Thing>, now?: boolean) => void;
  onAddThing: () => void;
  onRemoveThing: (j: number) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
  onBlur: () => void;
}) {
  const names = index.filter((e) => PEOPLE_TYPES.has(e.type)).map((e) => e.name);
  const listId = `scene-people-${i}`;
  return (
    <div className="flex flex-col gap-3 border-t border-border p-3" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && onBlur()}>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Name</span>
        <input value={s.name} maxLength={80} onChange={(e) => onEdit({ name: e.target.value })} className={inputCls} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">What the players see</span>
        <span className="text-xs text-muted">Only what they can see, hear and smell when they get here. Secrets go in a DM-only box below.</span>
        <textarea rows={3} value={s.seen} maxLength={1500} onChange={(e) => onEdit({ seen: e.target.value })} className={`${textarea} font-display text-base`} />
      </label>
      <datalist id={listId}>
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {s.things.map((t, j) => {
        const person = t.kind !== "object";
        return (
          <fieldset key={j} className="flex flex-col gap-2 rounded-md border border-border p-3">
            <legend className="px-1 text-xs font-semibold text-muted">{t.name || `New ${THING_KIND_LABEL[t.kind]}`}</legend>
            <div className="flex flex-wrap gap-2">
              <select aria-label="Kind" value={t.kind} onChange={(e) => onThing(j, { kind: e.target.value as ThingKind }, true)} className={`${select} h-9 w-auto! sm:text-sm`}>
                {(Object.keys(THING_KIND_LABEL) as ThingKind[]).map((k) => (
                  <option key={k} value={k}>
                    {THING_KIND_LABEL[k]}
                  </option>
                ))}
              </select>
              <input
                aria-label="Name"
                placeholder={person ? "Name, as in your wiki" : "What it is"}
                list={person ? listId : undefined}
                value={t.name}
                maxLength={120}
                onChange={(e) => onThing(j, linkTo({ ...t, name: e.target.value }, index))}
                className={`${inputCls} min-w-0 flex-1 basis-40`}
              />
            </div>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-xs text-muted">{person ? "Who they are, as the players see them" : "What it looks like"}</span>
              <textarea rows={2} value={t.who} maxLength={600} onChange={(e) => onThing(j, { who: e.target.value })} className={textarea} />
            </label>
            {person && (
              <>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-xs text-muted">Voice</span>
                  <input value={t.voice ?? ""} maxLength={200} onChange={(e) => onThing(j, { voice: e.target.value || undefined })} placeholder="Wheezy, calls everyone lad" className={inputCls} />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-xs text-muted">Lines, one per line</span>
                  <textarea rows={3} value={t.lines.join("\n")} onChange={(e) => onThing(j, { lines: e.target.value.split("\n").slice(0, 6) })} className={`${textarea} font-display italic`} />
                </label>
              </>
            )}
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-xs font-semibold text-dm-only">DM only</span>
              <textarea rows={2} value={t.dm ?? ""} maxLength={1200} onChange={(e) => onThing(j, { dm: e.target.value || undefined })} placeholder={person ? "What they know, and what makes them talk" : "What a check finds (with its DC), or what it does"} className={`${textarea} border-dm-only-line bg-dm-only-soft`} />
            </label>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label className="flex min-h-9 items-center gap-2">
                <input type="checkbox" checked={!!t.at} onChange={(e) => onThing(j, { at: e.target.checked ? [clamp(s.x + 10, 0, MAP_W), clamp(s.y, 0, MAP_H)] : undefined }, true)} className="size-4" />
                Show on the map
              </label>
              <button type="button" onClick={() => onRemoveThing(j)} className="ml-auto min-h-9 px-2 text-sm text-muted hover:text-bad hover:underline">
                Remove
              </button>
            </div>
          </fieldset>
        );
      })}
      <div className="flex flex-wrap items-center gap-2">
        {s.things.length < MAX_THINGS && (
          <button type="button" onClick={onAddThing} className={buttonQuiet}>
            + Add an NPC or object
          </button>
        )}
        <span className="ml-auto flex items-center gap-1">
          <button type="button" aria-label={`Move ${s.name} up`} disabled={i === 0} onClick={() => onMove(-1)} className="grid size-9 place-items-center rounded-md text-muted hover:bg-surface-2 disabled:opacity-40">
            ↑
          </button>
          <button type="button" aria-label={`Move ${s.name} down`} disabled={i === count - 1} onClick={() => onMove(1)} className="grid size-9 place-items-center rounded-md text-muted hover:bg-surface-2 disabled:opacity-40">
            ↓
          </button>
          <button type="button" onClick={onRemove} className="min-h-9 px-2 text-sm text-muted hover:text-bad hover:underline">
            Remove section
          </button>
        </span>
      </div>
    </div>
  );
}
