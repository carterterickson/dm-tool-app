"use client";

import Link from "next/link";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { FilterSelect } from "@/components/ui/filter-select";
import { buttonQuiet, input } from "@/components/ui/styles";
import { emptyCombat, makeCombatant, reduce as reduceCombat, type Action as CombatAction, type Combatant, type CombatState } from "@/features/combat/combat";
import { monsterCombatants, type MonsterData } from "@/features/compendium/monster";
import { tvDrawings, tvTokens, type TvFit, type TvMarks } from "@/features/display/protocol";
import { useDisplaySender } from "@/features/display/sender";
import { MAP_CHANNEL, type MapChannelMessage } from "@/features/dungeons/api";
import { TvControls } from "@/features/display/tv-controls";
import { TvPairing } from "@/features/display/tv-pairing";
import type { MapRecord, MapsApi } from "./api";
import { MapSizeSelect } from "./map-size-select";
import { CreatureDrawer } from "./creature-drawer";
import { FightPanel } from "./fight-panel";
import { baseName, COMBAT_CHANNEL, joinFight, nudge, sizeCells, tvTurns, type FightMessage } from "./fight";
import type { CreatureHit, MapEncounters } from "./fight-actions";
import { groupCombatants } from "@/features/encounters/encounter";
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
  refitToGrid,
  reduceMap,
  tokensFromCombat,
  type MapState,
  type Token,
} from "./state";

export { COMBAT_CHANNEL, type FightMessage } from "./fight";

/** A campaign PC as the map's fight needs it. */
export type PartyPc = { id: string; name: string; hpMax: number; ac: number | null; initBonus: number };

// Grouped so the bar reads as sections: what you do at the table, revealing rooms, marking up, setup.
const TOOL_GROUPS: { label: string; tools: { key: Tool; label: string; hint: string }[] }[] = [
  {
    label: "At the table",
    tools: [
      { key: "move", label: "Move", hint: "Drag tokens, drag the map to pan (or hold Space and drag with any tool), scroll or pinch to zoom." },
      { key: "measure", label: "Measure", hint: "Drag to measure a distance (2024 rules: every square is 5 ft). Players see it on the TV until your next click or Esc." },
      { key: "area", label: "Spell area", hint: "Drag from the caster to aim a cone, line, sphere or cube. Players see it on the TV. Esc clears it." },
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
  combatId: initialCombatId,
  party,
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
  /** The session's live fight row, so edits here save to the same fight Run shows. */
  combatId?: string | null;
  /** The campaign's party levels and game system, for the fight's difficulty line. */
  party?: { levels: number[]; system?: string | null; campaignId?: string | null; pcs?: PartyPc[] };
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
  // The fight (Dec 10 picks, layout A). In a session it is Run's fight: edits here save to the
  // same row and reach an open Run tab. Outside a session it is kept with the map.
  const [combat, setCombat] = useState<CombatState | null>(
    initialCombat ?? (sessionId ? null : (initialState.fight ?? null)),
  );
  const combatIdRef = useRef<string | undefined>(initialCombatId ?? undefined);
  /** The fight just ended here, saved as finished instead of wiped. */
  const endedFight = useRef<CombatState | null>(null);
  const [fightEdit, setFightEdit] = useState(0);
  const fight = (a: CombatAction | CombatAction[]) => {
    setCombat((c) => [a].flat().reduce((x, act) => reduceCombat(x, act), c ?? emptyCombat()));
    setFightEdit((n) => n + 1);
  };
  const [drawer, setDrawer] = useState(false);
  const [asideW, setAsideW] = useState(288);
  useEffect(() => {
    try {
      const w = Number(localStorage.getItem("dm-tool-map-panel"));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after hydration
      if (w >= 240 && w <= 520) setAsideW(w);
    } catch {}
  }, []);
  const [live, setLive] = useState(false);
  // What the TV shows (#515): what the DM sees (pan and zoom), 1-inch squares following the DM's
  // pan, or the whole map. Remembered on this device.
  const [fit, setFitState] = useState<TvFit>("view");
  useEffect(() => {
    try {
      const v = localStorage.getItem("dm-tool-tv-fit");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after hydration
      if (v === "true" || v === "whole") setFitState(v);
    } catch {}
  }, []);
  const setFit = (v: TvFit) => {
    setFitState(v);
    try {
      localStorage.setItem("dm-tool-tv-fit", v);
    } catch {}
  };
  const [marks, setMarks] = useState<TvMarks>({});
  const [showMarks, setShowMarks] = useState(true);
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

  // Live fight from the cockpit, and this map's own edits back to it.
  const combatCh = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(COMBAT_CHANNEL);
    ch.onmessage = (e: MessageEvent<FightMessage>) => {
      if (!e.data?.combat || e.data.from === "map") return;
      // Another session's Run tab is a different fight.
      if (e.data.sessionId && e.data.sessionId !== sessionId) return;
      setCombat(e.data.combat.combatants.length || e.data.combat.turn >= 0 ? e.data.combat : null);
      // Run names its saved row (none after it ends one), so edits here never revive an old fight.
      if (e.data.from === "run") combatIdRef.current = e.data.combatId;
      else if (e.data.combatId) combatIdRef.current = e.data.combatId;
    };
    ch.postMessage({ ask: true });
    combatCh.current = ch;
    return () => {
      ch.close();
      combatCh.current = null;
    };
  }, [sessionId]);

  // Save this map's fight edits (debounced) and tell an open Run tab. Saves run one after another,
  // so a second edit waits for the first insert's row id, and each save sends the newest fight.
  const latestFight = useRef(combat);
  useEffect(() => {
    latestFight.current = combat;
  }, [combat]);
  const latestTokens = useRef(state.tokens);
  useEffect(() => {
    latestTokens.current = state.tokens;
  }, [state.tokens]);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    if (!fightEdit) return;
    const state = combat ?? emptyCombat();
    // Ending a fight: Run drops the old row at once, so its next fight starts a new one.
    combatCh.current?.postMessage({ combat: state, from: "map", sessionId, combatId: combat ? combatIdRef.current : undefined } satisfies FightMessage);
    if (!sessionId) {
      dispatch({ type: "fight", fight: combat && combat.combatants.length ? combat : null });
      return;
    }
    const save = api.saveCombat;
    if (!save) return;
    if (!combat) {
      // Keep the finished fight (rounds, log) on its row for session history, like Run's End combat.
      const last = endedFight.current;
      endedFight.current = null;
      saving.current = saving.current.then(async () => {
        const id = combatIdRef.current;
        combatIdRef.current = undefined;
        if (last?.combatants.length) await save({ sessionId, combatId: id, state: last, active: false }).catch(() => setSaveState("error"));
      });
      return;
    }
    const t = setTimeout(() => {
      saving.current = saving.current.then(async () => {
        const now = latestFight.current;
        if (!now) return; // ended while waiting
        const id = await save({ sessionId, combatId: combatIdRef.current, state: now, active: true }).catch(() => {
          setSaveState("error");
          return null;
        });
        if (!id || combatIdRef.current === id) return;
        // Keep the row even if the fight ended meanwhile: the queued end save marks it finished.
        combatIdRef.current = id;
        if (latestFight.current) combatCh.current?.postMessage({ combat: latestFight.current, from: "map", sessionId, combatId: id } satisfies FightMessage);
      });
    }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs per local fight edit
  }, [fightEdit]);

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
      turns: tvTurns(combat, tvTokens(state, combat), state.tokens),
      drawings: tvDrawings(state),
      view: fit === "view" ? view : undefined,
      // 1-inch squares: the TV centres on the middle of this map view (#434 pick A).
      center: fit === "true" ? { x: Math.round(view.x + view.w / 2), y: Math.round(view.y + view.h / 2) } : undefined,
      marks: showMarks ? marks : undefined,
    });
  }, [live, frameId, tv, image, map.id, grid, state, combat, fit, view, marks, showMarks]);

  // Keys: T opens Add creatures; N / P next and back a turn; with a token selected, arrows move it,
  // Shift+H hides or shows it, Backspace or Delete removes it.
  const keysRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keysRef.current = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.("input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable], [role=dialog]") || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (k === "t" || k === "T") {
        e.preventDefault();
        setDrawer((d) => !d);
        return;
      }
      if (combat && combat.turn >= 0 && (k === "n" || k === "N") && !e.shiftKey) return void (e.preventDefault(), fight({ type: "next" }));
      if (combat && combat.turn >= 0 && (k === "p" || k === "P")) return void (e.preventDefault(), fight({ type: "prev" }));
      const t = state.tokens.find((x) => x.id === selected);
      if (!t) return;
      const dir = ({ ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as const)[k as "ArrowUp"];
      if (dir) {
        e.preventDefault();
        dispatch({ type: "token-move", id: t.id, to: nudge(grid, t, dir), grid });
      } else if (e.shiftKey && (k === "H" || k === "h")) {
        e.preventDefault();
        dispatch({ type: "token-update", id: t.id, patch: { hidden: !t.hidden } });
      } else if (k === "Backspace" || k === "Delete") {
        e.preventDefault();
        removeToken(t.id);
      }
    };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => keysRef.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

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

  const middle = () => ({ x: view.x + view.w / 2, y: view.y + view.h / 2 });
  const bounds = { width: image?.width ?? 1000, height: image?.height ?? 1000 };

  /** Library creature(s) → fight + tokens in free spots, lettered (Ghoul A, Ghoul B). */
  // On the map each creature rolls its own initiative, like D&D Beyond; Run's shared group roll
  // (the DMG option) made three ghouls always act together (#545).
  async function addCreature(hit: CreatureHit, count: number) {
    const entry = await api.getCreature?.(hit.id);
    if (!entry) return;
    const data = entry.data as unknown as MonsterData;
    joinWith(monsterCombatants(entry.id, { ...data, name: data.name || hit.name }, count).map((c) => ({ ...c, name: hit.name, cr: hit.cr, group: undefined })), sizeCells(data.size ?? hit.size));
  }

  function joinWith(made: Parameters<typeof joinFight>[5], cells = 1, extra: { assetId?: string } = {}) {
    joinGroups([{ made, cells, ...extra }]);
  }

  /** Several groups at once (a prepped encounter): each one letters and places after the last. */
  function joinGroups(groups: { made: Parameters<typeof joinFight>[5]; cells?: number; assetId?: string }[]) {
    // Library adds finish after a fetch: place against the map as it is now, not as it was on click.
    let tokens = latestTokens.current;
    let fighting = latestFight.current ?? emptyCombat();
    const actions: CombatAction[] = [];
    const added: Token[] = [];
    for (const g of groups) {
      const j = joinFight({ tokens }, fighting, grid, middle(), bounds, g.made, { cells: g.cells ?? 1, assetId: g.assetId });
      actions.push(...j.renames.map((r) => ({ type: "update" as const, id: r.id, patch: { name: r.name } })), { type: "add", combatants: j.combatants });
      for (const r of j.renames) for (const t of tokens.filter((x) => x.combatantId === r.id)) dispatch({ type: "token-update", id: t.id, patch: { name: r.name } });
      const names = new Map(j.renames.map((r) => [r.id, r.name]));
      fighting = { ...fighting, combatants: [...fighting.combatants.map((c) => (names.has(c.id) ? { ...c, name: names.get(c.id)! } : c)), ...j.combatants.map((c) => makeCombatant(c))] };
      tokens = [...tokens.map((t) => (t.combatantId && names.has(t.combatantId) ? { ...t, name: names.get(t.combatantId)! } : t)), ...j.tokens];
      added.push(...j.tokens);
    }
    // A new fight brings the party in too: the PCs belong in the turn order (#545).
    if (!latestFight.current?.combatants.length) {
      const p = partyJoin(latestFight.current, latestTokens.current);
      if (p.combatants.length) {
        actions.unshift({ type: "add", combatants: p.combatants });
        for (const l of p.links) dispatch({ type: "token-update", id: l.tokenId, patch: { combatantId: l.combatantId } });
      }
    }
    fight(actions);
    for (const t of added) dispatch({ type: "token-add", token: t });
    setSelected(added[0]?.id ?? null);
  }

  /** PCs not in `fighting` yet, as combatants, each linked to their token on the map when there is one. */
  function partyJoin(fighting: CombatState | null, tokens: Token[]) {
    const present = new Set((fighting?.combatants ?? []).map((c) => c.entityId).filter(Boolean));
    const ids = new Set((fighting?.combatants ?? []).map((c) => c.id));
    const add = (party?.pcs ?? []).filter((p) => !present.has(p.id));
    const links: { tokenId: string; combatantId: string }[] = [];
    const free = tokens.filter((t) => t.side === "pc" && (!t.combatantId || !ids.has(t.combatantId)));
    const claimed = new Set<string>();
    // Best match first: the PC's own art, then the exact name, then a first name ("Alice" for
    // "Alice Jones"). A token links to one PC only.
    const claim = (ok: (t: Token) => boolean) => free.find((t) => !claimed.has(t.id) && ok(t));
    const artOf = (p: PartyPc) => new Set(art.filter((a) => a.entityId === p.id).map((a) => a.assetId));
    const pick = new Map<string, Token>();
    for (const p of add) {
      const arts = artOf(p);
      const t = claim((t) => Boolean(t.assetId && arts.has(t.assetId)));
      if (t) {
        claimed.add(t.id);
        pick.set(p.id, t);
      }
    }
    for (const p of add) {
      if (pick.has(p.id)) continue;
      const t = claim((t) => t.name.toLowerCase() === p.name.toLowerCase());
      if (t) {
        claimed.add(t.id);
        pick.set(p.id, t);
      }
    }
    for (const p of add) {
      if (pick.has(p.id)) continue;
      const t = claim((t) => p.name.toLowerCase().startsWith(`${t.name.toLowerCase()} `));
      if (t) {
        claimed.add(t.id);
        pick.set(p.id, t);
      }
    }
    const combatants = add.map((p) => {
      const id = `pc-${p.id}`;
      const token = pick.get(p.id);
      if (token) links.push({ tokenId: token.id, combatantId: id });
      return { id, name: p.name, side: "pc" as const, entityId: p.id, hpMax: p.hpMax, ac: p.ac, initBonus: p.initBonus };
    });
    return { combatants, links };
  }

  function addParty() {
    const j = partyJoin(latestFight.current, latestTokens.current);
    if (!j.combatants.length) return;
    fight({ type: "add", combatants: j.combatants });
    for (const l of j.links) dispatch({ type: "token-update", id: l.tokenId, patch: { combatantId: l.combatantId } });
  }

  /** A prepped encounter (or one of its waves) joins the fight with tokens sized to each monster. */
  function addEncounter(data: MapEncounters, id: string, round: number) {
    const e = data.list.find((x) => x.id === id);
    if (!e) return;
    joinGroups(
      e.groups
        .filter((g) => g.round === round)
        .map((g) => {
          const info = g.libId ? data.monsters[g.libId] : undefined;
          const made = groupCombatants(g, info, 1).map((c) => ({ ...c, name: g.name, cr: info?.cr ?? g.cr, group: undefined }));
          return { made, cells: sizeCells(info?.data?.size) };
        }),
    );
  }

  /** A fighter already in the fight (the party from Run) gets a token. */
  function placeFighter(c: Combatant) {
    const j = joinFight(state, emptyCombat(), grid, middle(), bounds, [{ name: c.name, side: c.side }]);
    const t = j.tokens[0];
    const assetId = c.entityId ? art.find((a) => a.entityId === c.entityId && a.role === "token")?.assetId ?? art.find((a) => a.entityId === c.entityId)?.assetId : undefined;
    dispatch({ type: "token-add", token: { ...t, name: c.name, combatantId: c.id, assetId } });
    setSelected(t.id);
  }

  /** Every creature token on the map joins the fight; library stats when the name matches a monster. */
  async function addAllTokens() {
    // PC tokens join as the campaign's PCs, with their sheet numbers.
    const party = partyJoin(latestFight.current, latestTokens.current);
    const linked = new Set(party.links.map((l) => l.tokenId));
    if (party.links.length) {
      fight({ type: "add", combatants: party.combatants.filter((c) => party.links.some((l) => l.combatantId === c.id)) });
      for (const l of party.links) dispatch({ type: "token-update", id: l.tokenId, patch: { combatantId: l.combatantId } });
    }
    const loose = looseTokens().filter((t) => !linked.has(t.id));
    const made: { token: Token; c: Combatant | null; hp: number; data?: MonsterData; id?: string; cr?: number | null }[] = [];
    for (const t of loose) {
      let data: MonsterData | undefined;
      let id: string | undefined;
      let cr: number | null | undefined;
      if (t.side === "foe" && api.browseCreatures && api.getCreature) {
        const hit = (await api.browseCreatures({ q: baseName(t.name) }).catch(() => [])).find((h) => h.name.toLowerCase() === baseName(t.name).toLowerCase());
        const e = hit && (await api.getCreature(hit.id).catch(() => null));
        if (e) {
          data = e.data as unknown as MonsterData;
          id = e.id;
          cr = hit.cr;
        }
      }
      made.push({ token: t, c: null, hp: data?.hit_points ?? 10, data, id, cr });
    }
    const add = made.map(({ token, data, id, hp, cr }) => {
      const base = data && id ? monsterCombatants(id, data, 1)[0] : { name: token.name, side: token.side as Combatant["side"], hpMax: hp };
      return { ...base, name: token.name, side: token.side as Combatant["side"], id: `c${token.id}`, cr };
    });
    if (!add.length) return;
    fight({ type: "add", combatants: add });
    for (const t of loose) dispatch({ type: "token-update", id: t.id, patch: { combatantId: `c${t.id}` } });
  }

  /** Creature tokens not in the current fight; a link left by an ended fight or a removed fighter doesn't count. */
  function looseTokens() {
    const ids = new Set((combat?.combatants ?? []).map((c) => c.id));
    return state.tokens.filter((t) => (!t.combatantId || !ids.has(t.combatantId)) && t.side !== "object");
  }

  function endFight() {
    endedFight.current = combat;
    setCombat(null);
    setFightEdit((n) => n + 1);
  }

  /** Deleting a token also takes it out of the fight (D&D Beyond does the same). */
  function removeToken(id: string) {
    const t = state.tokens.find((x) => x.id === id);
    dispatch({ type: "token-remove", id });
    if (t?.combatantId && combat?.combatants.some((c) => c.id === t.combatantId)) fight({ type: "remove", id: t.combatantId });
    setSelected(null);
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
          : // Laptop: the page is the window; the map fills what's left and each side column scrolls on its own (#560).
            "flex min-h-0 flex-1 flex-col lg:h-[calc(100dvh-var(--shell-header-h,53px))] lg:flex-none lg:flex-row lg:overflow-hidden"
      }
    >
      {drawer && !full && (
        <aside className="order-2 flex max-h-[70vh] w-full shrink-0 flex-col border-t border-border bg-surface p-3 lg:order-none lg:h-full lg:max-h-none lg:min-h-0 lg:w-64 lg:border-t-0 lg:border-r">
          <CreatureDrawer
            api={api}
            onAdd={addCreature}
            offMap={(combat?.combatants ?? []).filter((c) => !c.dead && !state.tokens.some((t) => t.combatantId === c.id))}
            onPlace={placeFighter}
            onCustom={(c) => joinWith([{ name: c.name, side: c.side, hpMax: c.hp, hp: c.hp }])}
            onClose={() => setDrawer(false)}
            campaignId={party?.campaignId}
            onEncounter={addEncounter}
          />
        </aside>
      )}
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
          <button
            type="button"
            aria-pressed={drawer}
            onClick={() => setDrawer(!drawer)}
            title="Add creatures (T)"
            className={`inline-flex min-h-10 shrink-0 items-center rounded-md border px-3 text-sm font-medium ${drawer ? "border-accent bg-accent-soft text-text" : "border-border bg-surface hover:bg-surface-2"}`}
          >
            + Creatures
          </button>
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
          className={`relative ${full ? "min-h-0 flex-1" : "h-[62vh] min-h-80 lg:h-auto lg:min-h-0 lg:flex-1"}`}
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
            onMarks={setMarks}
            tvBox={live && fit === "true" && tv.tvSize && grid.type !== "none" ? { cx: view.x + view.w / 2, cy: view.y + view.h / 2, w: tv.tvSize.w * grid.size, h: tv.tvSize.h * grid.size } : undefined}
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
        style={{ "--panel-w": `${asideW}px` } as React.CSSProperties}
        className={`${full ? "hidden" : "flex"} relative order-3 w-full shrink-0 flex-col gap-3 overflow-y-auto border-t border-border bg-surface-2 p-3 lg:order-none lg:h-full lg:min-h-0 lg:w-[var(--panel-w)] lg:border-t-0 lg:border-l`}
      >
        <PanelResize width={asideW} onChange={setAsideW} />
        {combat && (combat.combatants.length > 0 || combat.turn >= 0) ? (
          <FightPanel
            combat={combat}
            dispatch={fight}
            selected={state.tokens.find((t) => t.id === selected)?.combatantId ?? null}
            onSelect={(id) => setSelected(state.tokens.find((t) => t.combatantId === id)?.id ?? null)}
            untracked={looseTokens().length}
            onAddAllTokens={addAllTokens}
            onEnd={endFight}
            party={party}
            onAddParty={(party?.pcs ?? []).some((p) => !combat.combatants.some((c) => c.entityId === p.id)) ? addParty : undefined}
          />
        ) : (
          <section aria-label="Fight" className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface p-3">
            <h2 className="w-full text-sm font-semibold">Fight</h2>
            {state.tokens.some((t) => t.side !== "object") && (
              <button type="button" className={small} onClick={addAllTokens}>
                Fight with these tokens
              </button>
            )}
            {!!party?.pcs?.length && (
              <button type="button" className={small} onClick={addParty}>
                + The party
              </button>
            )}
            <button type="button" className={small} onClick={() => setDrawer(true)}>
              + Creatures
            </button>
          </section>
        )}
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
          <div className="flex flex-col gap-1" role="group" aria-label="The TV shows">
            <span className="text-xs font-medium text-muted">The TV shows</span>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ["view", "What I see"],
                  ["true", "1-inch squares"],
                  ["whole", "Whole map"],
                ] as const
              ).map(([k, label]) => (
                <button key={k} type="button" aria-pressed={fit === k} className={chip(fit === k)} onClick={() => setFit(k)}>
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted" role="status">
              {fit === "view"
                ? "Drag and zoom your map; the TV shows the same part."
                : fit === "true"
                  ? tv.tvSize
                    ? "One square is one inch on the TV, for minis. Drag your map to move it; the dashed box shows what players see."
                    : "Turn on 1 cell = 1 inch on the TV first. Until then it shows the whole map."
                  : "The TV shows the whole map, whatever you zoom to."}
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showGrid}
              onChange={(e) => setShowGrid(e.target.checked)}
            />
            Grid on the TV
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showMarks}
              onChange={(e) => setShowMarks(e.target.checked)}
            />
            Measure and spell areas on the TV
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
          className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3"
        />

        <section aria-label="Rooms" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3">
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

        <section aria-label="Tokens" className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3">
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
                className={`${inputAuto} min-w-0 max-w-full`}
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
                No tokens yet. Add one or place the combatants from the Run screen.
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
              <div className="flex flex-wrap gap-2">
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
                    removeToken(sel.id);
                    setSelected(null);
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
          )}
        </section>

        <details className="group flex flex-col gap-3 rounded-lg border border-border bg-surface p-3">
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
                // Boxes and rooms follow the new grid (#540). Save them before the grid, since
                // the new grid reloads the map from the server.
                const next = refitToGrid(saved, g);
                dispatch({ type: "replace", state: next });
                setGrid(g);
                setSaveState("saving");
                api
                  .saveState({ mapId: map.id, sessionId, state: next })
                  .then(() => api.saveMap({ mapId: map.id, grid: g }))
                  .then(() => setSaveState("saved"))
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

/** Drag the side panel's left edge to make it wider or narrower (laptop). Remembered on this device. */
function PanelResize({ width, onChange }: { width: number; onChange: (w: number) => void }) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Panel width"
      aria-valuemin={240}
      aria-valuemax={520}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize"
      className="absolute inset-y-0 left-0 hidden w-1.5 cursor-col-resize hover:bg-accent/30 focus-visible:bg-accent/40 lg:block"
      onKeyDown={(e) => {
        const d = e.key === "ArrowLeft" ? 16 : e.key === "ArrowRight" ? -16 : 0;
        if (!d) return;
        e.preventDefault();
        const w = Math.min(520, Math.max(240, width + d));
        onChange(w);
        try {
          localStorage.setItem("dm-tool-map-panel", String(w));
        } catch {}
      }}
      onPointerDown={(e) => {
        e.preventDefault();
        const startX = e.clientX;
        const startW = width;
        let w = width;
        const move = (ev: PointerEvent) => {
          w = Math.min(520, Math.max(240, startW + (startX - ev.clientX)));
          onChange(w);
        };
        const up = () => {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          try {
            localStorage.setItem("dm-tool-map-panel", String(w));
          } catch {}
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
      }}
    />
  );
}
