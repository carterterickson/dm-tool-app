"use client";

import { COMBAT_CHANNEL, type FightMessage } from "@/features/maps/fight";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { emptyCombat, reduce, type Action, type CombatState } from "@/features/combat/combat";
import { monsterCombatants, type MonsterData } from "@/features/compendium/monster";
import { MentionTextarea } from "@/features/lore/mention-textarea";
import { makeResolver } from "@/features/lore/resolver";
import { InWorldClock } from "@/features/sessions/clocks";
import { PrepSheet } from "@/features/sessions/prep-sheet";
import { carryForwardSecrets, threadStatus } from "@/features/sessions/prep";
import { extractMentions, Markdown } from "@/lib/markdown";
import type { CockpitApi, CockpitProps, EventRow, RuleEntry } from "./api";
import { requestMood } from "@/features/audio/links";
import { PaneBoundary } from "@/components/ui/pane-boundary";
import { CombatPanel } from "./combat-panel";
import { TableModeClass, TableModeMenu, tableModeClass, useTableMode } from "./table-mode";
import { CockpitSound, CockpitTableRoll, CombatHouseRules, TablesPanel } from "./extras";
import { CockpitTv } from "@/features/display/cockpit-tv";
import { PartyPlaceSelect } from "@/features/places/party-here";
import { mergeEvents } from "./merge-events";
import { revealAudience } from "./reveal";
import { Lifeline, OffScriptButton } from "./lifeline";
import { PacingTimer } from "./pacing-timer";
import { AttendanceChip, SessionControl } from "./end-session";
import { RunViewer, useRunViewer } from "./run-viewer";
import { SearchPins, type Pin } from "./side-panel";
import { ArcGlance } from "./arc-glance";
import { NowScene } from "./now-scene";
import { castFor } from "./cast";
import { SceneList } from "@/features/scenes/scene-cards";
import { BlockFocus, LoreMoments, OffScriptPanel, PinReveal, TonightList, TonightPicker, useBlockRun, WikiPop, type BlockApi } from "./block-run";
import { reskinned } from "./run-blocks";
import { CombatOverlay, NextPart, NowHelp, PartyList, Popover } from "./guide";
import { MiniPlayer } from "@/features/audio/mini-player";
import { MOODS } from "@/features/worldbuilding/types";

const NO_BLOCK_API: BlockApi = {
  saveTap: async () => Promise.reject(new Error("Not available here")),
  noteTap: async () => [],
  swapSpare: async () => Promise.reject(new Error("Not available here")),
  saveReskin: async () => ({}),
  revealToPlayers: async () => Promise.reject(new Error("Not available here")),
  offScriptIdeas: async () => ({ ok: false, error: "Not available here" }),
  twistIdeas: async () => ({ ok: false, error: "Not available here" }),
  reskinSpare: async () => ({ ok: false, error: "Not available here" }),
};

type Tab = "scene" | "agenda" | "combat" | "notes" | "lore" | "tools";

/**
 * Table cockpit (F-05.01), Verdigris "scene focus" layout: the scene in play sits on top,
 * one row of panes under it (keys 1–6 switch them), and on a laptop a rail on the right
 * keeps the quick note and Off-script within reach whatever pane is open.
 */
// Stable, so NowScene and SceneList don't read a fresh [] as new server data.
const NO_SCENES: NonNullable<CockpitProps["scenes"]> = [];

export function Cockpit({ api, ...p }: CockpitProps & { api: CockpitApi }) {
  const { session, worldId } = p;
  // Block mode has no Scene tab (blocks are the scenes, note on #400), so it opens on Agenda.
  const hasBlocks = (p.run?.plan.order.length ?? 0) > 0;
  const tabs = hasBlocks ? TABS.filter(([k]) => k !== "scene") : TABS;
  const [tab, setTab] = useState<Tab>(p.combat?.state.combatants.length ? "combat" : hasBlocks ? "agenda" : "scene");
  const [prep, setPrep] = useState(p.prep);
  const wide = useWide();
  const rail = useRail();
  const left = useLeftWidth();
  const tucked = wide && rail.collapsed;
  const [local, setEvents] = useState<EventRow[]>([]);
  // Story tools log through server actions, so refreshed server events are merged with ones added here.
  const events = useMemo(() => mergeEvents(p.events, local), [p.events, local]);
  const [story, setStory] = useState(p.story);
  // Secrets revealed this session drop off each NPC's "Knows" line straight away.
  // Attitudes changed tonight, so every look-up (guide and combat) shows the same one (Codex on #527).
  const [attitudeNow, setAttitudeNow] = useState<Record<string, string>>({});
  const roleplay = useMemo(() => {
    const rp = p.extras?.roleplay;
    if (!rp) return rp;
    const shown = new Set(story.filter((r) => r.type === "secret" && r.status === "revealed").map((r) => r.id));
    return Object.fromEntries(
      Object.entries(rp).map(([id, r]) => [id, { ...r, attitude: attitudeNow[id] ?? r.attitude, knows: shown.size ? r.knows.filter((k) => !shown.has(k.id)) : r.knows }]),
    );
  }, [p.extras?.roleplay, story, attitudeNow]);
  const [index, setIndex] = useState(p.index);
  // A refresh (e.g. after the Run viewer closes) brings new server data: take it.
  const [seen, setSeen] = useState({ prep: p.prep, story: p.story, index: p.index });
  if (p.prep !== seen.prep || p.story !== seen.story || p.index !== seen.index) {
    setSeen({ prep: p.prep, story: p.story, index: p.index });
    if (p.prep !== seen.prep) setPrep(p.prep);
    if (p.story !== seen.story) setStory(p.story);
    if (p.index !== seen.index) setIndex(p.index);
  }
  const [pins, setPins] = useState<Pin[]>([]);
  // Guided Run (#464): the look-up, note, TV and Off script panels open from buttons; combat opens full screen.
  const [open, setOpen] = useState<"look" | "note" | "tv" | "off" | "roll" | "arcs" | null>(null);
  const [combatOpen, setCombatOpen] = useState(false);
  const [rules, setRules] = useState<Record<string, RuleEntry>>({});
  const [combatId, setCombatId] = useState(p.combat?.id);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [combat, dispatch] = useReducer((s: CombatState, a: Action) => reduce(s, a), p.combat?.state ?? emptyCombat());
  const search = useRef<HTMLInputElement>(null);
  // The combat screen has its own look-up; "/" goes there while a fight is open (Codex on #527).
  const combatSearch = useRef<HTMLInputElement>(null);
  const first = useRef(true);
  const resolve = useMemo(() => makeResolver(worldId, index), [worldId, index]);
  const pcs = story.filter((r) => r.type === "pc" && !["retired", "dead"].includes(r.status));
  const [arcsOpen, setArcsOpen] = useState(false);
  const boost = useMemo(() => new Set(p.prep.sections.flatMap((s) => s.items.flatMap((i) => extractMentions(i.text).map((m) => m.id)))), [p.prep]);

  // Combat music when initiative starts (T-09.04.04): round goes from 0 to 1.
  const lastRound = useRef(combat.round);
  useEffect(() => {
    if (lastRound.current === 0 && combat.round >= 1) requestMood("combat");
    lastRound.current = combat.round;
  }, [combat.round]);

  // Pages opened from here show inside Run (maps, handouts, new scene, lore, Ctrl+K).
  const viewer = useRunViewer(usePathname());

  // "/" focuses search from anywhere (T-05.02.01).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      const keys = hasBlocks ? TABS.filter(([k]) => k !== "scene") : TABS;
      if (n >= 1 && n <= keys.length) {
        e.preventDefault();
        setTab(keys[n - 1][0]);
        return;
      }
      if (e.key !== "/") return;
      e.preventDefault();
      if (document.querySelector("[data-testid=combat-screen]")) {
        combatSearch.current?.focus();
        return;
      }
      if (document.querySelector("[data-guide]")) setOpen("look");
      else setTab("lore");
      requestAnimationFrame(() => search.current?.focus());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hasBlocks]);

  // A fight run on this session's battle map (Dec 10 picks) saves itself; Run follows along.
  const fromMap = useRef(false);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(COMBAT_CHANNEL);
    ch.onmessage = (e: MessageEvent<FightMessage>) => {
      const m = e.data;
      if (m?.from !== "map" || m.sessionId !== session.id || !m.combat) return;
      fromMap.current = true;
      dispatch({ type: "reset", state: m.combat });
      setCombatId(m.combatId);
    };
    return () => ch.close();
  }, [session.id]);

  // Autosave the fight (debounced).
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // The map already saved it.
    if (fromMap.current) {
      fromMap.current = false;
      return;
    }
    if (!combat.combatants.length && !combatId) return;
    const t = setTimeout(() => {
      setSaveState("saving");
      api
        .saveCombat({ sessionId: session.id, combatId, state: combat })
        .then((id) => {
          setCombatId(id);
          setSaveState("saved");
        })
        .catch(() => setSaveState("error"));
    }, 600);
    return () => clearTimeout(t);
  }, [combat, combatId, api, session.id]);

  // Load stat blocks for pinned rules and for monsters shown from the tracker.
  useEffect(() => {
    for (const pin of pins) if (pin.kind === "rule" && !rules[pin.id]) api.getRule(pin.id).then((r) => r && setRules((all) => ({ ...all, [r.id]: r })));
  }, [pins, rules, api]);

  const addEvent = useCallback((e: EventRow) => setEvents((all) => [...all, e]), []);
  // Run around blocks (Stage 4): when Prep picked blocks for tonight, the block in play is the centre.
  const runBlocks = useBlockRun(p.run, { worldId, campaignId: p.campaignId, sessionId: session.id, api: api.blocks ?? NO_BLOCK_API, onEvent: addEvent, onSecretRevealed: (id) => setStory((all) => all.map((x) => (x.id === id ? { ...x, status: "revealed" } : x))), log: async (text) => addEvent(await api.logEvent({ sessionId: session.id, kind: "improvised", text })), openView: viewer.open, preview: p.preview });
  const blockMode = runBlocks.enabled;
  // Laptop block mode fits the screen: measure where the body starts so it ends at the bottom edge.
  const fit = blockMode && wide;
  const { ref: fitRef, top: fitTop } = useFitTop(fit);
  // Scene-like blocks (#400) carry a map and sections: give the card more room until the DM drags the divider.
  const split = useSplit(p.run?.blocks.some((b) => b.fields.scene?.trim()) ? 0.66 : 0.6);
  const endCombat = async () => {
    const defeated = combat.combatants.filter((c) => c.side === "foe" && (c.hp <= 0 || c.dead)).map((c) => c.name);
    const id = await api.saveCombat({ sessionId: session.id, combatId, state: combat, active: false });
    const e = await api.logEvent({
      sessionId: session.id,
      kind: "combat",
      text: `Combat ended after ${combat.round} round${combat.round === 1 ? "" : "s"}. Defeated: ${defeated.join(", ") || "none"}.`,
      data: { combatId: id },
    });
    addEvent(e);
    dispatch({ type: "reset", state: emptyCombat() });
    setCombatId(undefined);
    setTab("notes");
  };

  const showRule = (id: string) => {
    setPins((all) => [{ kind: "rule" as const, id }, ...all.filter((x) => x.id !== id)].slice(0, 8));
    setTab("lore");
  };

  const fight = async (names: string[]) => {
    const counts = new Map<string, number>();
    for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
    for (const [name, count] of counts) {
      const hit = (await api.searchRules(name, ["creature"])).find((h) => h.name.toLowerCase() === name.toLowerCase());
      const rule = hit && (await api.getRule(hit.id));
      if (rule) {
        const already = combat.combatants.filter((c) => c.compendiumId === rule.id).length;
        dispatch({ type: "add", combatants: monsterCombatants(rule.id, rule.data as unknown as MonsterData, count, already + 1) });
      } else dispatch({ type: "add", combatants: Array.from({ length: count }, (_, i) => ({ name: `${name} ${i + 1}`, side: "foe" as const, hpMax: 10 })) });
    }
    dispatch({ type: "rollInit", onlyMissing: true });
    setTab("combat");
    // The guide shows combat as its own screen (Codex on #527).
    setCombatOpen(true);
  };

  const paneTitle = "eyebrow";
  const [mode, setMode] = useTableMode();
  const [offScript, setOffScript] = useState(false);
  const logNote = async (text: string) => addEvent(await api.logEvent({ sessionId: session.id, kind: "note", text }));
  const onAttitude = async (npc: { id: string; name: string }, from: string, to: string) => {
    setAttitudeNow((a) => ({ ...a, [npc.id]: to }));
    addEvent(await api.logEvent({ sessionId: session.id, kind: "note", text: `@[${npc.name}](${npc.id}) feels ${to} toward the party (was ${from || "neutral"})`, entityId: npc.id }));
  };
  const count: Partial<Record<Tab, number>> = { combat: combat.combatants.length, notes: events.length, lore: pins.length };
  const lifeline = (
    <PaneBoundary name="Off-script">
      <Lifeline
        bare={blockMode}
        open={offScript || blockMode}
        onOpenChange={setOffScript}
        index={index}
        partyLevel={p.partyLevel}
        sessionNumber={session.number}
        onPin={(id) => {
          setPins((all) => [{ kind: "entity" as const, id }, ...all.filter((x) => x.id !== id)]);
          setTab("lore");
          // The guide has no Lore tab: show the pin in Look up instead (Codex on #527).
          if (blockMode && wide) setOpen("look");
        }}
        onCanon={async (c) => {
          const made = await api.createStub({ worldId, name: c.name, type: c.type, summary: c.summary, fields: c.fields, tags: ["improvised", `improvised-s${session.number}`] });
          addEvent(await api.logEvent({ sessionId: session.id, kind: "improvised", text: `Improvised ${c.type === "npc" ? "NPC" : "place"} @[${made.name}](${made.id})`, entityId: made.id }));
          setPins((all) => [{ kind: "entity" as const, id: made.id }, ...all]);
          setIndex((all) => [{ id: made.id, name: made.name, type: made.type, aliases: [], tags: ["improvised"], summary: c.summary, status: "", campaign_id: null }, ...all]);
        }}
        onLog={async (text) => addEvent(await api.logEvent({ sessionId: session.id, kind: "improvised", text }))}
        onFight={fight}
      />
    </PaneBoundary>
  );
  // In block mode the lifeline is the "Instant details" tab of one Off script! panel. It's always
  // open in the left column on a laptop, under the block on a phone (note on #343: no button, no right panel).
  const offScriptPanel = blockMode ? (
    <section aria-labelledby="off-script-h" id="off-script" className="flex scroll-mt-24 flex-col gap-2">
      <h2 id="off-script-h" className="eyebrow text-lifeline">Off script!</h2>
      <OffScriptPanel s={runBlocks} details={lifeline} onLog={async (text) => addEvent(await api.logEvent({ sessionId: session.id, kind: "improvised", text }))} />
    </section>
  ) : (
    lifeline
  );
  const toldPlanned = async (r: import("./run-blocks").PlannedReveal) => {
    if (r.secretId) {
      addEvent(await api.revealSecret({ sessionId: session.id, secretId: r.secretId, to: "the party" }));
      setStory((all) => all.map((x) => (x.id === r.secretId ? { ...x, status: "revealed" } : x)));
    } else addEvent(await api.logEvent({ sessionId: session.id, kind: "reveal", text: `Planned reveal: ${r.text}` }));
  };
  const loreMoments = blockMode ? <LoreMoments s={runBlocks} index={index} events={events} onSecretTold={toldPlanned} /> : null;
  const wikiPop = blockMode ? <WikiPop s={runBlocks} index={index} /> : null;
  const quickNote = <QuickNote api={api} sessionId={session.id} worldId={worldId} index={index} onEvent={addEvent} />;
  // Sidebar cards: the note box first, then everything about time in one place.
  const railCard = "flex flex-col gap-3 rounded-xl border border-border bg-surface-2 p-4";
  // When the sidebar is tucked away the same card shrinks to the timer and its pause button,
  // so the timer keeps its state (note #248).
  const time = (
    <section aria-labelledby="time-h" className={tucked ? "flex flex-col items-center" : railCard}>
      <h2 id="time-h" className={tucked ? "sr-only" : paneTitle}>
        Time
      </h2>
      <div className="flex flex-col gap-1.5">
        <span className={tucked ? "sr-only" : "eyebrow"}>Real time</span>
        <div className={tucked ? "flex flex-col items-center" : "flex flex-wrap items-center gap-x-3 gap-y-1"}>
          <PacingTimer
            sessionId={session.id}
            startedAt={session.started_at}
            plannedEnd={p.prep.plannedEnd}
            breakEvery={p.prep.breakEvery}
            pausedAt={p.prep.pausedAt}
            pausedMinutes={p.prep.pausedMinutes}
            onSave={api.setPrepMeta}
            compact={tucked}
          />
        </div>
      </div>
      <div className={tucked ? "hidden" : "flex flex-col gap-1.5 border-t border-border pt-3"}>
        <span className="eyebrow">In the world</span>
        <InWorldClock sessionId={session.id} initial={p.prep.clock} label={session.in_world_date} onSave={api.setPrepMeta} />
      </div>
    </section>
  );
  const cast = castFor(prep, p.scenes ?? NO_SCENES, index);
  // Pin from the NPCs card: the card lands on top of the Lore tab with its attitude meter.
  const pinNpc = (id: string) => {
    setPins((all) => [{ kind: "entity" as const, id }, ...all.filter((x) => !(x.kind === "entity" && x.id === id))].slice(0, 8));
    setTab("lore");
  };
  const npcs = (
    <section aria-labelledby="cast-h" className={railCard}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="cast-h" className={paneTitle}>
          NPCs
        </h2>
        <Link href={`/w/${worldId}/lore?type=npc`} className="text-xs text-muted hover:text-text hover:underline">
          All NPCs
        </Link>
      </div>
      {cast.fallback && (
        <p className="text-xs text-muted">{cast.rows.length ? "None linked in tonight's scenes or prep yet. From your world:" : "No NPCs in this world yet."}</p>
      )}
      {cast.rows.length > 0 && (
        <ul className="-mx-1 flex flex-col">
          {cast.rows.map((r) => {
            const pinned = pins.some((x) => x.kind === "entity" && x.id === r.id);
            return (
              <li key={r.id} className="flex items-center gap-1">
                {/* Name on top, where they appear under it: both stay readable when the sidebar is narrow. */}
                <Link href={`/w/${worldId}/lore/${r.id}`} className="flex min-w-0 flex-1 flex-col rounded-md px-1 py-1 text-sm hover:bg-surface">
                  <span className="truncate font-medium text-accent">{r.name}</span>
                  {r.where && <span className="truncate text-xs text-muted">{r.where}</span>}
                </Link>
                <PinButton name={r.name} pinned={pinned} onClick={() => pinNpc(r.id)} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
  // Two-column panes switch to a grid on wide screens; a hidden pane must stay hidden there too.
  const pane = (k: Tab, grid = false) => (tab !== k ? "hidden" : grid ? "flex xl:grid" : "flex");

  // Laptop, tonight's blocks from Prep: the guided Run (Carter's pick A with his notes on #464).
  const guide = blockMode && wide;
  // The app menu folds to icons while the guide is open, for more room (#464). The saved choice is left alone.
  useEffect(() => {
    if (!guide) return;
    const el = document.documentElement;
    const before = el.dataset.rail;
    el.dataset.rail = "icons";
    return () => {
      if (before) el.dataset.rail = before;
      else delete el.dataset.rail;
    };
  }, [guide]);
  // A new block starts at its top: heading and arriving read-aloud (Codex on #527).
  const blockId = runBlocks.block?.id;
  useEffect(() => {
    if (!guide) return;
    const mid = document.querySelector<HTMLElement>("[data-testid=run-middle]");
    if (mid) mid.scrollTop = 0;
  }, [guide, blockId]);
  if (guide) {
    const b = runBlocks.block;
    const at = b ? runBlocks.tonight.findIndex((x) => x.id === b.id) : -1;
    const nextRaw = at >= 0 ? runBlocks.tonight[at + 1] : undefined;
    // Up next shows the next block as tonight's reskin has it (Codex on #527).
    const next = nextRaw && reskinned(nextRaw, runBlocks.reskins);
    const kitMood = b?.fields.scene_music?.trim() || undefined;
    const fighting = combat.combatants.length > 0;
    const toggle = (k: NonNullable<typeof open>) => (v: boolean) => setOpen(v ? k : null);
    const combatPanel = (
      <PaneBoundary name="Combat">
        <Panel title="Initiative" hint="Add the party and monsters, then start">
          <CombatPanel state={combat} dispatch={dispatch} pcs={pcs} api={api} onShowRule={showRule} onEnd={async () => {
            await endCombat();
            // Both End combat buttons go back to the guide (Codex on #527).
            setCombatOpen(false);
          }} encounters={p.encounters} />
        </Panel>
        <CombatHouseRules worldId={worldId} extras={p.extras} />
      </PaneBoundary>
    );
    const fightCall = b && (b.fields.foes?.trim() || b.type === "fight") && (
      <section aria-label="Combat" className="flex flex-wrap items-center gap-3 rounded-lg border border-foe/40 bg-surface p-3 text-sm">
        <span aria-hidden className="text-lg">⚔</span>
        <span className="min-w-0 flex-1">
          <b>If it turns to a fight:</b> {b.fields.foes?.trim() || "set up the foes in the tracker."}
        </span>
        <button type="button" onClick={() => setCombatOpen(true)} className="inline-flex min-h-9 items-center rounded-md bg-bad px-3 text-sm font-semibold text-white hover:opacity-90">
          {fighting ? "Back to combat" : "Start combat"}
        </button>
      </section>
    );
    return (
      <TableModeClass value={tableModeClass(mode)}>
      <div className={`flex min-h-0 flex-1 flex-col bg-bg text-text ${tableModeClass(mode)}`} data-testid="cockpit" data-guide onClickCapture={viewer.onClickCapture}>
        <RunViewer viewing={viewer.viewing} onClose={viewer.close} />
        <h1 className="sr-only">Run: {session.title ? `Session ${session.number}, ${session.title}` : `Session ${session.number}`}</h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-surface px-4 py-2">
          <div className="flex min-w-0 flex-col">
            <span className="text-xs text-muted">Session {session.number}</span>
            <Link href={`/w/${worldId}/c/${p.campaignId}/s/${session.id}`} className="truncate font-display text-lg leading-tight font-semibold hover:underline" title="Open this session's prep">
              {session.title || `Session ${session.number}`}
            </Link>
          </div>
          <TableModeMenu mode={mode} onChange={setMode} />
          <span className={`text-xs ${saveState === "error" ? "text-bad" : "text-muted"}`} role="status">
            {saveState === "saving" ? "Saving…" : saveState === "error" ? "Not saved, check connection" : ""}
          </span>
          {session.status === "live" && (
            <AttendanceChip sessionId={session.id} pcs={pcs.map((pc) => ({ id: pc.id, name: pc.name, player: pc.fields.player || undefined }))} attendance={p.prep.attendance} onSave={p.preview ? async () => ({}) : undefined} />
          )}
          <span className="flex-1" />
          <div className="flex flex-wrap items-center justify-center gap-2" data-testid="run-tools">
          {/* Combat is always one tap away, even in a talk block when a fight breaks out (Codex on #527). */}
          <button
            type="button"
            onClick={() => setCombatOpen(true)}
            className={`inline-flex min-h-9 items-center rounded-md px-3 text-sm font-semibold ${fighting ? "bg-bad text-white" : "bg-surface-2 hover:bg-border"}`}
          >
            {fighting ? `⚔ Combat, round ${combat.round}` : "⚔ Combat"}
          </button>
          <Popover soft label="Roll" icon={<span aria-hidden>🎲</span>} open={open === "roll"} onOpenChange={toggle("roll")} width="28rem" keepMounted>
            <CockpitTableRoll worldId={worldId} extras={p.extras} onLog={logNote} />
            <TablesPanel worldId={worldId} campaignId={p.campaignId} sessionNumber={session.number} pcs={pcs} extras={p.extras} preview={p.preview} />
          </Popover>
          <Popover soft label="Add note" icon={<span aria-hidden>✎</span>} open={open === "note"} onOpenChange={toggle("note")} width="28rem" keepMounted>
            {quickNote}
            <div className="border-t border-border pt-3">
              <h2 className="eyebrow mb-2">Tonight&apos;s log</h2>
              <SessionLog events={events} resolve={resolve} />
            </div>
          </Popover>
          {pcs.length > 0 && (
            <Popover soft label="Arcs" icon={<span aria-hidden>◎</span>} open={open === "arcs"} onOpenChange={toggle("arcs")} width="44rem">
              <ArcGlance pcs={pcs} rows={story} worldId={worldId} campaignId={p.campaignId} className="columns-2 gap-2" />
            </Popover>
          )}
          <Popover soft label="TV" icon={<span aria-hidden>📺</span>} open={open === "tv"} onOpenChange={toggle("tv")} width="26rem" keepMounted>
            <CockpitTv combat={combat} combatId={combatId} title={session.title || `Session ${session.number}`} worldId={worldId} sessionId={session.id} />
          </Popover>
          </div>
          <span className="flex-1" />
          <SessionControl sessionId={session.id} status={session.status} pcs={pcs.map((pc) => ({ id: pc.id, name: pc.name, player: pc.fields.player || undefined }))} attendance={p.prep.attendance} preview={p.preview} />
        </div>

        <div ref={fitRef} className="flex-1">
          <div className="grid min-h-0 grid-cols-[16.5rem_minmax(0,1fr)_23rem] overflow-hidden" style={{ height: `calc(100dvh - ${fitTop}px)` }}>
            <aside aria-label="Contents and tools" className="relative flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain border-r border-border bg-surface p-3" data-testid="run-left">
              <Popover label={<span className="font-normal text-muted">Wiki, rules, NPCs…</span>} icon={<span aria-hidden>🔍</span>} open={open === "look"} onOpenChange={toggle("look")} align="left" width="30rem" keepMounted>
                <PaneBoundary name="Look up">
                  <SearchPins ref={search} worldId={worldId} index={index} boost={boost} api={api} pins={pins} setPins={setPins} rules={rules} roleplay={roleplay} suggest={cast.rows}
                    onAttitude={onAttitude}
                    pinAction={(e) => <PinReveal s={runBlocks} e={e} />}
                  />
                </PaneBoundary>
              </Popover>
              <PartyList pcs={pcs} combat={combat} />
              {/* Where the party is (Codex on #527): kept from the old Tools pane. */}
              <PartyPlaceSelect
                campaignId={p.campaignId}
                current={p.currentPlaceId ?? null}
                places={index.filter((e) => e.type === "location" || e.type === "site").map((e) => ({ id: e.id, name: e.name }))}
                set={p.preview ? async () => {} : undefined}
              />
              <TonightList s={runBlocks} spots />
              <Popover label="Off script!" icon={<span aria-hidden>⚑</span>} open={open === "off"} onOpenChange={toggle("off")} align="left" width="30rem" keepMounted className="[&>button]:border-lifeline/50 [&>button]:text-lifeline">
                {offScriptPanel}
              </Popover>
              <span className="flex-1" />
              <div className="sticky bottom-0 bg-surface pt-1">
                <MiniPlayer sounds={p.extras?.sounds ?? []} moods={MOODS} mood={kitMood} />
              </div>
            </aside>

            <main aria-label="The guide" className="relative min-h-0 overflow-y-auto overscroll-contain" data-testid="run-middle">
              <div className="mx-auto flex max-w-[50rem] flex-col gap-5 px-6 py-5">
                <PaneBoundary name="The block">
                  <BlockFocus
                    s={runBlocks}
                    resolve={resolve}
                    book={{
                      after: (
                        <>
                          {fightCall}
                          <div className="rounded-xl border border-border bg-surface p-3.5">{loreMoments}</div>
                        </>
                      ),
                    }}
                  />
                </PaneBoundary>
              </div>
            </main>

            <aside aria-label="Up next" className="relative flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain border-l border-border p-3" data-testid="run-right">
              <h2 className="eyebrow px-1">Up next</h2>
              <NowHelp b={b} pcs={pcs} sessionId={session.id} />
              <PaneBoundary name="Story tools">
                <NextPart title="Secrets, clues and threads" tone="dm">
                  <StoryActions api={api} sessionId={session.id} story={story} setStory={setStory} onEvent={addEvent} sessionNumber={session.number} worldId={worldId} />
                </NextPart>
                {p.storyTools && <NextPart title="The world moves">{p.storyTools}</NextPart>}
              </PaneBoundary>
              {next && (
                <NextPart title={`Next: ${next.name}`}>
                  {next.fields.read_aloud?.trim() ? (
                    <div className="ra-box text-base">
                      <p className="ra-label">Read aloud</p>
                      <Markdown text={next.fields.read_aloud} resolve={resolve} />
                    </div>
                  ) : (
                    <p className="text-sm text-muted">{next.fields.goal || next.summary || "No read-aloud yet."}</p>
                  )}
                </NextPart>
              )}
              <PaneBoundary name="The agenda">
                <NextPart title="Tonight's plan" open={false}>
                  <PrepSheet sessionId={session.id} worldId={worldId} initial={p.prep} value={prep} onChange={setPrep} index={index} compact onSave={api.savePrep} onMeta={api.setPrepMeta} />
                </NextPart>
              </PaneBoundary>
              <NextPart title="Time" open={false}>
                {time}
              </NextPart>
            </aside>
          </div>
        </div>
        {combatOpen && (
          <CombatOverlay
            aside={
              <PaneBoundary name="Look up">
                <SearchPins ref={combatSearch} worldId={worldId} index={index} boost={boost} api={api} pins={pins} setPins={setPins} rules={rules} roleplay={roleplay} suggest={cast.rows} onAttitude={onAttitude} />
              </PaneBoundary>
            }
            round={combat.round}
            onClose={() => setCombatOpen(false)}
            onEnd={async () => {
              if (fighting) await endCombat();
              setCombatOpen(false);
            }}
          >
            {combatPanel}
          </CombatOverlay>
        )}
      </div>
      </TableModeClass>
    );
  }

  return (
    <div className={`flex min-h-0 flex-1 flex-col bg-bg text-text ${tableModeClass(mode)}`} data-testid="cockpit" onClickCapture={viewer.onClickCapture}>
      <RunViewer viewing={viewer.viewing} onClose={viewer.close} />
      <h1 className="sr-only">Run: {session.title ? `Session ${session.number}, ${session.title}` : `Session ${session.number}`}</h1>
      <div className="flex flex-col gap-2 border-b border-border bg-surface px-3 py-2 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <div className="flex min-w-0 flex-col">
            {session.title && <span className="text-xs text-muted">Session {session.number}</span>}
            <Link href={`/w/${worldId}/c/${p.campaignId}/s/${session.id}`} className="truncate font-semibold hover:underline" title="Open this session's prep">
              {session.title || `Session ${session.number}`}
            </Link>
          </div>
          <span className={`text-xs ${saveState === "error" ? "text-bad" : "text-muted"}`} role="status">
            {saveState === "saving" ? "Saving…" : saveState === "error" ? "Not saved, check connection" : ""}
          </span>
          {session.status === "live" && (
            <AttendanceChip
              sessionId={session.id}
              pcs={pcs.map((pc) => ({ id: pc.id, name: pc.name, player: pc.fields.player || undefined }))}
              attendance={p.prep.attendance}
              onSave={p.preview ? async () => ({}) : undefined}
            />
          )}
          <span className="run-tools relative ml-auto flex items-center gap-1">
            <SessionControl sessionId={session.id} status={session.status} pcs={pcs.map((pc) => ({ id: pc.id, name: pc.name, player: pc.fields.player || undefined }))} attendance={p.prep.attendance} preview={p.preview} />
            {!blockMode && <OffScriptButton open={offScript} onClick={() => setOffScript((o) => !o)} />}
            <button
              type="button"
              onClick={() => {
                setTab("tools");
                requestAnimationFrame(() => document.getElementById("cockpit-tv")?.scrollIntoView({ block: "center", behavior: "smooth" }));
              }}
              title="Show things to the players on the TV"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-2 sm:min-h-9"
            >
              <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 5h18v12H3zM8 21h8M12 17v4" />
              </svg>
              TV
            </button>
            <TableModeMenu mode={mode} onChange={setMode} />
          </span>
        </div>
        <PartyStrip pcs={pcs} combat={combat} />
        {pcs.length > 0 && (
          <button
            type="button"
            aria-expanded={arcsOpen}
            onClick={() => setArcsOpen((o) => !o)}
            className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-md px-1 text-sm font-semibold text-accent sm:min-h-9"
          >
            Arcs
            <span aria-hidden className={`text-xs transition-transform ${arcsOpen ? "rotate-180" : ""}`}>▾</span>
          </button>
        )}
        {arcsOpen && <ArcGlance pcs={pcs} rows={story} worldId={worldId} campaignId={p.campaignId} />}
      </div>

      <div className="flex-1" ref={fitRef}>
        <div
          className={`mx-auto grid w-full max-w-[110rem] gap-4 p-3 sm:p-5 ${fit ? "lg:gap-5 lg:overflow-hidden" : "lg:items-start lg:gap-6"} ${blockMode ? "lg:grid-cols-[var(--left)_minmax(0,1fr)_var(--rail)]" : "lg:grid-cols-[minmax(0,1fr)_var(--rail)]"}`}
          style={{ "--rail": tucked ? "3.5rem" : `${rail.width}px`, "--left": `${left.width}px`, ...(fit ? { height: `calc(100dvh - ${fitTop}px)` } : {}) } as React.CSSProperties}
          data-fit={fit ? "" : undefined}
        >
          {/* Laptop, block mode: everything fits the screen; each column scrolls on its own only if it must (note on #343). */}
          {blockMode && wide && (
            <div className={`relative ${fit ? "min-h-0" : ""}`}>
              <div className={`relative -mr-2 flex flex-col gap-4 overflow-y-auto overscroll-contain pr-2 ${fit ? "h-full min-h-0" : ""}`} data-testid="run-left">
                <TonightList s={runBlocks} />
                <div className="rounded-xl border border-lifeline/40 bg-surface-2 p-3">{offScriptPanel}</div>
              </div>
              {/* Drag the right edge to resize, like the right rail (note on #388). */}
              <ColumnHandle edge="right" label="Resize the left column" width={left.width} min={LEFT_MIN} max={LEFT_MAX} onWidth={left.setWidth} />
            </div>
          )}
          <div className={`flex min-w-0 flex-col gap-4 ${fit ? "relative min-h-0 overflow-y-auto overscroll-contain" : ""}`} data-testid={fit ? "run-middle" : undefined}>
            {blockMode ? (
              <PaneBoundary name="The block">
                {!wide && <TonightPicker s={runBlocks} />}
                {fit ? (
                  <div className="flex flex-col" style={{ flex: "0 0 auto", height: `min(${Math.round(split.value * 100)}%, calc(100% - ${PANES_MIN}))`, minHeight: "12rem" }}>
                    <BlockFocus s={runBlocks} resolve={resolve} look={p.blockLook} fit />
                  </div>
                ) : (
                  <BlockFocus s={runBlocks} resolve={resolve} look={p.blockLook} />
                )}
                {fit && <SplitHandle value={split.value} onChange={split.set} />}
                {!wide && (
                  <section aria-label="Up next" className="flex flex-col gap-3">
                    <h2 className="eyebrow px-1">Up next</h2>
                    <NowHelp b={runBlocks.block} pcs={pcs} sessionId={session.id} />
                  </section>
                )}
                {!wide && <div className="rounded-xl border border-lifeline/40 bg-surface-2 p-4">{offScriptPanel}</div>}
                {!wide && (
                  <details className="rounded-xl border border-border bg-surface p-4">
                    <summary className="cursor-pointer text-sm font-semibold">Lore moments and wiki</summary>
                    <div className="flex flex-col gap-4 pt-3">
                      {loreMoments}
                      {wikiPop}
                    </div>
                  </details>
                )}
              </PaneBoundary>
            ) : (
            <PaneBoundary name="The scene">
              <NowScene
                scenes={p.scenes ?? NO_SCENES}
                prep={prep}
                onPrep={setPrep}
                worldId={worldId}
                campaignId={p.campaignId}
                resolve={resolve}
                preview={p.preview}
                onFight={() => setTab("combat")}
                onOpen={() => setTab("scene")}
              />
            </PaneBoundary>
            )}
            {!wide && !blockMode && lifeline}

            <nav aria-label="Run screen panes" className={`${fit ? "shrink-0" : "sticky top-[61px] z-[4]"} -mx-3 flex gap-1.5 overflow-x-auto border-b border-border bg-bg px-3 py-2 sm:mx-0 sm:rounded-xl sm:border sm:bg-surface sm:p-1.5`}>
              {tabs.map(([k, label], i) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={tab === k}
                  title={`${label} (${i + 1})`}
                  onClick={() => setTab(k)}
                  className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg ${fit ? "px-2.5" : "px-3.5"} text-sm transition-colors ${tab === k ? "bg-accent font-semibold text-accent-text" : "text-muted hover:bg-surface-2 hover:text-text"}`}
                >
                  {label}
                  {!!count[k] && (
                    <span aria-hidden="true" className={`rounded-full px-1.5 font-mono text-xs tabular-nums ${tab === k ? "bg-accent-text/20" : "bg-surface-2"}`}>
                      {count[k]}
                    </span>
                  )}
                </button>
              ))}
            </nav>

            <div className={fit ? "relative -mr-2 flex min-h-[13rem] flex-1 flex-col gap-4 overflow-y-auto overscroll-contain pr-2 @container" : "contents"} data-testid={fit ? "run-panes" : undefined}>
            <div className={`${pane("scene")} flex-col gap-4`}>
              <SceneList worldId={worldId} campaignId={p.campaignId} scenes={p.scenes ?? NO_SCENES} index={index} preview={p.preview} compact />
            </div>

            <div
              aria-label="Agenda pane"
              role="group"
              className={
                fit
                  ? `${tab !== "agenda" ? "hidden" : "grid"} h-full min-h-[12rem] grid-cols-2 gap-3 ${p.storyTools ? "grid-rows-2" : "grid-rows-1"} @3xl:grid-cols-3 @3xl:grid-rows-1`
                  : `${pane("agenda", true)} flex-col gap-4 xl:grid-cols-2 xl:items-start`
              }
            >
              <Panel title="Tonight's plan" hint="Tick items off as they happen" fit={!fit} fill={fit} className={fit && p.storyTools ? "row-span-2 @3xl:row-span-1" : ""}>
                <PaneBoundary name="The agenda">
                  <PrepSheet sessionId={session.id} worldId={worldId} initial={p.prep} value={prep} onChange={setPrep} index={index} compact onSave={api.savePrep} onMeta={api.setPrepMeta} />
                </PaneBoundary>
              </Panel>
              <div className={fit ? "contents" : "flex flex-col gap-4"}>
                <PaneBoundary name="Story tools">
                  <Panel title="Secrets, clues and threads" hint="Mark what the party learns" fit={!fit && !p.storyTools} fill={fit}>
                    <StoryActions api={api} sessionId={session.id} story={story} setStory={setStory} onEvent={addEvent} sessionNumber={session.number} worldId={worldId} />
                  </Panel>
                  {p.storyTools && (
                    <Panel title="The living world" hint="Date, clocks and rumors" fit={!fit} fill={fit}>
                      {p.storyTools}
                    </Panel>
                  )}
                </PaneBoundary>
              </div>
            </div>

            <div className={`${pane("combat")} flex-col gap-3`}>
              <PaneBoundary name="Combat">
                <Panel title="Initiative" hint="Add the party and monsters, then start">
                  <CombatPanel state={combat} dispatch={dispatch} pcs={pcs} api={api} onShowRule={showRule} onEnd={endCombat} encounters={p.encounters} />
                </Panel>
                <CombatHouseRules worldId={worldId} extras={p.extras} />
              </PaneBoundary>
            </div>

            <div className={`${pane("notes")} flex-col gap-4`}>
              <PaneBoundary name="Notes">
                {!wide && <Panel>{quickNote}</Panel>}
                <Panel title="Session log" hint="Newest first">
                  <SessionLog events={events} resolve={resolve} />
                </Panel>
              </PaneBoundary>
            </div>

            <div className={`${pane("lore")} flex-col gap-4`}>
              <PaneBoundary name="Search and pins">
                <SearchPins ref={search} worldId={worldId} index={index} boost={boost} api={api} pins={pins} setPins={setPins} rules={rules} roleplay={roleplay} suggest={cast.rows}
                  onAttitude={onAttitude}
                />
              </PaneBoundary>
            </div>

            <div className={`${pane("tools", true)} flex-col gap-4 xl:grid-cols-2 xl:items-start`}>
              {!wide && (
                <div className="flex flex-col gap-4 xl:col-span-2">
                  {time}
                  {npcs}
                </div>
              )}
              <PaneBoundary name="Tables, sound and TV">
                {/* Each tool in its own box, under its own heading, so it's clear what affects what (note on #216). */}
                <div className="flex flex-col gap-4">
                  <Panel>
                    <CockpitTableRoll worldId={worldId} extras={p.extras} onLog={logNote} />
                    {!!p.extras?.tables.length && <hr className="border-border" />}
                    <TablesPanel worldId={worldId} campaignId={p.campaignId} sessionNumber={session.number} pcs={pcs} extras={p.extras} preview={p.preview} />
                  </Panel>
                  <Panel>
                    <PartyPlaceSelect
                      campaignId={p.campaignId}
                      current={p.currentPlaceId ?? null}
                      places={index.filter((e) => e.type === "location" || e.type === "site").map((e) => ({ id: e.id, name: e.name }))}
                      set={p.preview ? async () => {} : undefined}
                    />
                  </Panel>
                  {!!p.extras?.sounds.length && !(blockMode && wide) && (
                    <Panel>
                      <CockpitSound extras={p.extras} />
                    </Panel>
                  )}
                </div>
                <Panel>
                  <CockpitTv combat={combat} combatId={combatId} title={session.title || `Session ${session.number}`} worldId={worldId} sessionId={session.id} />
                </Panel>
              </PaneBoundary>
            </div>
            </div>
          </div>

          {wide && (
            <div className={fit ? "relative min-h-0" : "sticky top-[77px]"}>
            {/* Drag the left edge to resize; collapse to a strip with the timer (note #248). */}
            {!tucked && <ColumnHandle edge="left" label="Resize sidebar" width={rail.width} min={RAIL_MIN} max={RAIL_MAX} onWidth={rail.setWidth} />}
            <aside aria-label="Quick tools" className={`relative flex flex-col gap-4 overflow-y-auto overscroll-contain ${fit ? "h-full" : "max-h-[calc(100dvh-93px)]"}`}>
              <button
                type="button"
                onClick={() => rail.setCollapsed(!tucked)}
                aria-expanded={!tucked}
                aria-label={tucked ? "Show sidebar" : "Hide sidebar"}
                title={tucked ? "Show sidebar" : "Hide sidebar"}
                className={`flex min-h-9 items-center gap-1.5 rounded-md text-xs text-muted hover:bg-surface-2 hover:text-text ${tucked ? "justify-center self-stretch border border-border bg-surface" : "self-end px-2"}`}
              >
                <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  {tucked ? <path d="M10 3.5 5.5 8l4.5 4.5" /> : <path d="M6 3.5 10.5 8 6 12.5" />}
                </svg>
                {!tucked && "Hide"}
              </button>
              {!blockMode && <div className={offScript && !tucked ? railCard : "hidden"}>{offScriptPanel}</div>}
              {blockMode && <div className={tucked ? "hidden" : railCard}>{wikiPop}</div>}
              {blockMode && <div className={tucked ? "hidden" : railCard}>{loreMoments}</div>}
              {blockMode && !!p.extras?.sounds.length && (
                <div className={tucked ? "hidden" : railCard}>
                  <CockpitSound extras={p.extras} />
                </div>
              )}
              <div className={tucked ? "hidden" : railCard}>{quickNote}</div>
              {time}
              <div className={tucked ? "hidden" : "contents"}>{npcs}</div>
            </aside>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * A titled box in a cockpit pane, so each group reads as its own thing (note on #216).
 * `fit` caps it at the screen height on wide screens and scrolls inside, so a long list
 * doesn't run far past its neighbor.
 */
function Panel({ title, hint, fit, fill, className = "", children }: { title?: string; hint?: string; fit?: boolean; /** Fill the grid cell and scroll inside it (laptop Run, block mode). */ fill?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={`flex min-w-0 flex-col rounded-xl border border-border bg-surface shadow-sm ${fill ? "min-h-0" : ""} ${className}`} data-panel={title}>
      {title && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-border px-4 py-2.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          {hint && !fill && <p className="text-xs text-muted">{hint}</p>}
        </div>
      )}
      <div className={`flex flex-col gap-4 p-4 ${fill ? "relative min-h-0 flex-1 overflow-y-auto overscroll-contain" : fit ? "xl:max-h-[calc(100dvh-10rem)] xl:overflow-y-auto xl:overscroll-contain" : ""}`}>{children}</div>
    </div>
  );
}

/** One-tap pin for an NPC row (#125). */
function PinButton({ name, pinned, onClick }: { name: string; pinned: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={pinned ? `${name} is pinned. Show on the Lore tab` : `Pin ${name}`}
      title={pinned ? "Pinned: open the Lore tab" : "Pin to the Lore tab"}
      className={`flex min-h-9 shrink-0 items-center gap-1 rounded-md border px-2 text-xs ${pinned ? "border-accent bg-accent-soft text-accent" : "border-border text-muted hover:border-accent hover:text-text"}`}
    >
      <PinIcon />
      {pinned ? "Pinned" : "Pin"}
    </button>
  );
}

export function PinIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 2h4l-.5 4 2.5 2.5H4L6.5 6z" />
      <path d="M8 8.5V14" />
    </svg>
  );
}

const TABS: [Tab, string][] = [
  ["scene", "Scene"],
  ["agenda", "Agenda"],
  ["combat", "Combat"],
  ["notes", "Notes"],
  ["lore", "Lore"],
  ["tools", "Tools & TV"],
];

const RAIL_KEY = "dmtool:cockpit-rail";
const RAIL_MIN = 240;
const RAIL_MAX = 520;
const RAIL_DEFAULT = 336;

/** Width and collapsed state of the quick-tools sidebar, remembered on this device. */
function useRail() {
  const [state, setState] = useState({ width: RAIL_DEFAULT, collapsed: false });
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(RAIL_KEY) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore after hydration
      if (raw) setState({ width: clampRail(Number(raw.width) || RAIL_DEFAULT), collapsed: !!raw.collapsed });
    } catch {
      /* defaults */
    }
  }, []);
  const save = (next: { width: number; collapsed: boolean }) => {
    setState(next);
    try {
      localStorage.setItem(RAIL_KEY, JSON.stringify(next));
    } catch {
      /* convenience only */
    }
  };
  return {
    ...state,
    setWidth: (width: number) => save({ ...state, width: clampRail(width) }),
    setCollapsed: (collapsed: boolean) => save({ ...state, collapsed }),
  };
}

export function clampRail(w: number) {
  return Math.round(Math.min(RAIL_MAX, Math.max(RAIL_MIN, w)));
}

/** A column edge: drag it, or focus it and use the arrow keys. The right rail's handle sits on its left edge; the left column's on its right edge. */
function ColumnHandle({ edge, label, width, min, max, onWidth }: { edge: "left" | "right"; label: string; width: number; min: number; max: number; onWidth: (w: number) => void }) {
  const dir = edge === "left" ? -1 : 1;
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") onWidth(width - 24 * dir);
        else if (e.key === "ArrowRight") onWidth(width + 24 * dir);
        else return;
        e.preventDefault();
      }}
      onPointerDown={(e) => {
        e.preventDefault();
        const startX = e.clientX;
        const start = width;
        const move = (ev: PointerEvent) => onWidth(start + (ev.clientX - startX) * dir);
        const up = () => {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          document.body.style.cursor = "";
        };
        document.body.style.cursor = "col-resize";
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
      }}
      className={`group absolute top-0 bottom-0 z-[5] flex w-3 cursor-col-resize justify-center focus-visible:outline-none ${edge === "left" ? "-left-3" : "-right-4"}`}
    >
      <span className="h-full w-0.5 rounded-full bg-transparent transition-colors group-hover:bg-accent group-focus-visible:bg-accent" />
    </div>
  );
}

const LEFT_KEY = "dmtool:run-left";
const LEFT_MIN = 200;
const LEFT_MAX = 440;
const LEFT_DEFAULT = 240;
/** The tabs under the block card always keep this much room, so Tonight's plan and Secrets stay in view (note on #388). */
const PANES_MIN = "20rem";

/** Width of the Run left column (Tonight + Off script), remembered on this device. */
function useLeftWidth() {
  const [width, setWidth] = useState(LEFT_DEFAULT);
  useEffect(() => {
    const v = Number(localStorage.getItem(LEFT_KEY));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore after hydration
    if (v) setWidth(clampLeft(v));
  }, []);
  return {
    width,
    setWidth: (w: number) => {
      const next = clampLeft(w);
      setWidth(next);
      try {
        localStorage.setItem(LEFT_KEY, String(next));
      } catch {
        /* convenience only */
      }
    },
  };
}

export function clampLeft(w: number) {
  return Math.round(Math.min(LEFT_MAX, Math.max(LEFT_MIN, w)));
}

/** Where an element starts on the page, kept up to date as the header above it wraps or resizes. */
function useFitTop(on: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(160);
  useEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    const measure = () => setTop(Math.round(el.getBoundingClientRect().top + window.scrollY));
    measure();
    const ro = new ResizeObserver(measure);
    if (el.previousElementSibling) ro.observe(el.previousElementSibling);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [on]);
  return { ref, top };
}

const SPLIT_KEY = "dmt-run-split";
const clampSplit = (v: number) => Math.min(0.8, Math.max(0.3, v));

/** How much of the middle column the block card takes on a laptop, remembered on this device. */
function useSplit(initial = 0.6) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    const v = Number(localStorage.getItem(SPLIT_KEY));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore after hydration
    if (v) setValue(clampSplit(v));
  }, []);
  return {
    value,
    set: (v: number) => {
      const next = clampSplit(v);
      setValue(next);
      try {
        localStorage.setItem(SPLIT_KEY, String(next));
      } catch {
        /* convenience only */
      }
    },
  };
}

/**
 * Between the block card and the tabs: drag up or down, or focus it and use the arrow keys.
 * It measures the middle column itself (its direct parent is a zero-size `contents` wrapper, which made
 * every drag jump to the top value, #491) and never goes past the point where the tabs keep their room,
 * so each drag shows on screen.
 */
function SplitHandle({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const column = () => ref.current?.closest<HTMLElement>("[data-testid=run-middle]") ?? null;
  /** The largest share the card can really get: the panes under it keep PANES_MIN. */
  const ceiling = (col: HTMLElement) => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return col.clientHeight > 0 ? (col.clientHeight - parseFloat(PANES_MIN) * rem) / col.clientHeight : 0.8;
  };
  const set = (v: number) => {
    const col = column();
    onChange(col ? Math.min(v, ceiling(col)) : v);
  };
  /** The share the card really has on screen right now (window height changes move the ceiling). */
  const current = () => {
    const col = column();
    const card = ref.current?.previousElementSibling as HTMLElement | null;
    return col && card && col.clientHeight > 0 ? card.getBoundingClientRect().height / col.clientHeight : value;
  };
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const col = column();
    const sync = () => setShown(current());
    sync();
    if (!col) return;
    const ro = new ResizeObserver(sync);
    ro.observe(col);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- column/current read refs
  }, [value]);
  return (
    <div
      ref={ref}
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize the block card"
      aria-valuemin={30}
      aria-valuemax={80}
      aria-valuenow={Math.round(shown * 100)}
      tabIndex={0}
      title="Drag to give the block card more or less room"
      onKeyDown={(e) => {
        if (e.key === "ArrowUp") set(current() - 0.05);
        else if (e.key === "ArrowDown") set(current() + 0.05);
        else return;
        e.preventDefault();
      }}
      onPointerDown={(e) => {
        const col = column();
        if (!col) return;
        e.preventDefault();
        // Move by how far the pointer travels, so the card doesn't jump on the first pixel.
        const start = current();
        const y0 = e.clientY;
        const move = (ev: PointerEvent) => set(start + (ev.clientY - y0) / col.clientHeight);
        const up = () => {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          window.removeEventListener("pointercancel", up);
          document.body.style.cursor = "";
        };
        document.body.style.cursor = "row-resize";
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        window.addEventListener("pointercancel", up);
      }}
      className="group -my-3 flex h-6 shrink-0 cursor-row-resize touch-none items-center justify-center focus-visible:outline-none"
    >
      <span className="h-1 w-12 rounded-full bg-border transition-colors group-hover:bg-accent group-focus-visible:bg-accent" />
    </div>
  );
}

/** Laptop and up: the quick-tools rail is on screen. Before hydration it reads as a phone. */
function useWide() {
  return useSyncExternalStore(
    (on) => {
      const m = window.matchMedia("(min-width: 1024px)");
      m.addEventListener("change", on);
      return () => m.removeEventListener("change", on);
    },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false,
  );
}

/** Party strip (T-05.01.04): every PC at a glance, AC, passive Perception, HP and conditions. Fits 7 on a laptop. */
function PartyStrip({ pcs, combat }: { pcs: CockpitProps["story"]; combat: CombatState }) {
  if (!pcs.length) return null;
  return (
    <ul aria-label="Party" tabIndex={0} className="-mx-3 flex gap-1.5 overflow-x-auto px-3 text-xs sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] sm:overflow-visible sm:px-0">
      {pcs.map((p) => {
        const c = combat.combatants.find((x) => x.entityId === p.id);
        return (
          <li key={p.id} className="flex min-w-32 shrink-0 flex-col justify-center rounded-md border border-border bg-bg px-2 py-1 sm:min-w-0">
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className="token size-2.5 shrink-0" />
              <span className="min-w-0 truncate font-semibold">{p.name}</span>
              {c && <span className={`ml-auto font-mono ${c.hp <= 0 ? "text-bad" : c.hp / c.hpMax <= 0.5 ? "text-warn" : "text-text"}`}>{c.hp}/{c.hpMax}</span>}
            </span>
            <span className="flex items-center gap-2 pl-4 font-mono whitespace-nowrap text-muted">
              {p.fields.ac && <span title="Armor class">AC {p.fields.ac}</span>}
              {p.fields.passive && <span title="Passive Perception">PP {p.fields.passive}</span>}
              {c && c.conditions.length > 0 && <span className="min-w-0 truncate font-sans text-warn">{c.conditions.map((k) => k.name).join(", ")}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Secrets, clues and threads with one-click table actions (T-03.04.05, T-05.07.01). */
function StoryActions({
  api,
  sessionId,
  story,
  setStory,
  onEvent,
  sessionNumber,
  worldId,
}: {
  api: CockpitApi;
  sessionId: string;
  story: CockpitProps["story"];
  setStory: (fn: (s: CockpitProps["story"]) => CockpitProps["story"]) => void;
  onEvent: (e: EventRow) => void;
  sessionNumber: number;
  worldId: string;
}) {
  const [revealing, setRevealing] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const party = story.filter((r) => r.type === "pc" && !["retired", "dead"].includes(r.status)).map((r) => ({ id: r.id, name: r.name }));
  const secrets = carryForwardSecrets(story, 50);
  const threads = threadStatus(story, sessionNumber).filter((t) => !["resolved", "dropped"].includes(t.status));
  const clues = story.filter((r) => r.type === "clue" && r.status !== "found");
  const patch = (id: string, status: string, fields: Record<string, string> = {}) =>
    setStory((all) => all.map((r) => (r.id === id ? { ...r, status, fields: { ...r.fields, ...fields } } : r)));
  const h = "eyebrow";
  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-1">
        <h2 className={`${h} text-dm-only`}>Secrets to reveal</h2>
        {secrets.length === 0 && <p className="text-xs text-muted">None waiting.</p>}
        {secrets.map((s) => (
          <div key={s.id} className="flex flex-col gap-1 rounded-md border border-dm-only-line bg-dm-only-soft p-2 text-sm">
            <span>
              <Link href={`/w/${worldId}/lore/${s.id}`} target="_blank" className="hover:underline">{s.name}</Link>
              {s.status === "hinted" && <span className="text-xs text-muted"> · hinted</span>}
            </span>
            {revealing === s.id ? (
              <form
                className="flex flex-col gap-1"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const a = revealAudience(party, picked);
                  onEvent(await api.revealSecret({ sessionId, secretId: s.id, to: a.to, pcIds: a.pcIds, text: a.text }));
                  patch(s.id, "revealed", { revealed_to: a.to, revealed_in: String(sessionNumber) });
                  setRevealing(null);
                }}
              >
                <fieldset className="flex flex-wrap gap-1">
                  <legend className="mb-1 text-xs text-muted">Who learned it? None ticked means the whole party.</legend>
                  {party.map((pc) => {
                    const on = picked.includes(pc.id);
                    return (
                      <label key={pc.id} className={`flex min-h-8 cursor-pointer items-center gap-1 rounded border px-2 text-xs ${on ? "border-pc bg-surface font-medium text-pc" : "border-border bg-surface text-muted"}`}>
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={on}
                          onChange={() => setPicked((all) => (on ? all.filter((x) => x !== pc.id) : [...all, pc.id]))}
                        />
                        {on ? "✓ " : ""}
                        {pc.name}
                      </label>
                    );
                  })}
                </fieldset>
                <span className="flex gap-1">
                  <button className="min-h-8 rounded bg-accent px-2 text-xs text-accent-text">
                    Reveal to {revealAudience(party, picked).to}
                  </button>
                  <button type="button" onClick={() => setRevealing(null)} className="min-h-8 rounded px-2 text-xs text-muted hover:underline">
                    Cancel
                  </button>
                </span>
              </form>
            ) : (
              <span className="flex gap-1">
                <button type="button" onClick={() => { setPicked([]); setRevealing(s.id); }} className="min-h-8 rounded border border-border bg-surface px-2 text-xs">Revealed…</button>
                {s.status !== "hinted" && (
                  <button
                    type="button"
                    onClick={async () => {
                      onEvent(await api.revealSecret({ sessionId, secretId: s.id, to: "the party", partial: true }));
                      patch(s.id, "hinted");
                    }}
                    className="min-h-8 rounded border border-border bg-surface px-2 text-xs"
                  >
                    Hinted
                  </button>
                )}
              </span>
            )}
          </div>
        ))}
      </section>
      {clues.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className={h}>Clues</h2>
          {clues.map((c) => (
            <label key={c.id} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                onChange={async () => {
                  onEvent(await api.markClueFound({ sessionId, clueId: c.id }));
                  patch(c.id, "found");
                }}
              />
              {c.name}
            </label>
          ))}
        </section>
      )}
      <section className="flex flex-col gap-1">
        <h2 className={h}>Threads</h2>
        {threads.length === 0 && <p className="text-xs text-muted">No open threads.</p>}
        {threads.map((t) => (
          <div key={t.id} className="flex items-center justify-between gap-2 text-sm">
            <span className={t.status === "hot" ? "font-medium" : ""}>{t.name}</span>
            <button
              type="button"
              disabled={t.sessionsAgo === 0}
              onClick={async () => {
                onEvent(await api.touchThread({ sessionId, threadId: t.id }));
                patch(t.id, t.status, { last_session: String(sessionNumber) });
              }}
              className="min-h-8 shrink-0 rounded border border-border px-2 text-xs disabled:opacity-40"
            >
              {t.sessionsAgo === 0 ? "Came up ✓" : "Came up"}
            </button>
          </div>
        ))}
      </section>
    </div>
  );
}

/** Quick note with @-mentions, plus "mark moment", loot and consequences (T-05.07.02, T-05.07.03). */
function QuickNote({
  api,
  sessionId,
  worldId,
  index,
  onEvent,
}: {
  api: CockpitApi;
  sessionId: string;
  worldId: string;
  index: CockpitProps["index"];
  onEvent: (e: EventRow) => void;
}) {
  const [text, setTextRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // An unsent note survives a reload or a crashed tab (T-14.07.01).
  const draftKey = `dmtool:note-draft:${sessionId}`;
  useEffect(() => {
    try {
      const saved = localStorage.getItem(draftKey);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore after hydration
      if (saved) setTextRaw(saved);
    } catch {
      /* no storage */
    }
  }, [draftKey]);
  const setText = (v: string) => {
    setTextRaw(v);
    try {
      if (v.trim()) localStorage.setItem(draftKey, v);
      else localStorage.removeItem(draftKey);
    } catch {
      /* no storage */
    }
  };
  const send = async (kind: "note" | "moment" | "loot") => {
    if (!text.trim()) return;
    setBusy(true);
    setFailed(false);
    const firstMention = extractMentions(text)[0]?.id;
    try {
      onEvent(await api.logEvent({ sessionId, kind, text: text.trim(), entityId: firstMention }));
      setText("");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="flex flex-col gap-2">
      <h2 className="eyebrow">Quick note</h2>
      <div
        className="flex flex-col gap-2"
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.defaultPrevented) {
            e.preventDefault();
            send("note");
          }
        }}
      >
        <MentionTextarea value={text} onChange={setText} index={index} worldId={worldId} label="Quick note" rows={2} placeholder="What just happened? @ to link. Enter saves." />
        {failed && (
          <p role="alert" className="text-sm text-bad">
            Couldn&apos;t save that note. It&apos;s kept here; try again when you&apos;re back online.
          </p>
        )}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2 [&>button]:whitespace-nowrap">
          <button type="button" disabled={busy} onClick={() => send("note")} className="min-h-9 rounded-md bg-accent px-3 text-sm font-medium text-accent-text">
            Note
          </button>
          <button type="button" disabled={busy} onClick={() => send("moment")} className="min-h-9 rounded-md border border-border px-3 text-sm" title="Big moment or memorable quote, for the recap">
            ★ Moment
          </button>
          <button type="button" disabled={busy} onClick={() => send("loot")} className="min-h-9 rounded-md border border-border px-3 text-sm">
            Loot
          </button>
          {api.quickConsequence && (
            <button
              type="button"
              disabled={busy || !text.trim()}
              title="Something the party did that will come back (#tags work)"
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await api.quickConsequence!({ sessionId, text: text.trim() });
                  if (r.event) onEvent(r.event);
                  setText("");
                } finally {
                  setBusy(false);
                }
              }}
              className="min-h-9 rounded-md border border-border px-3 text-sm"
            >
              ⇢ Consequence
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/** The session log, newest first, with timestamps and mention links. */
function SessionLog({ events, resolve }: { events: EventRow[]; resolve: ReturnType<typeof makeResolver> }) {
  const icon: Record<string, string> = { note: "·", moment: "★", reveal: "◆", improvised: "✦", combat: "⚔", thread: "↻", clue: "?", loot: "◇", roll: "⚄" };
  return (
    <section aria-label="Session notes" className="flex flex-col gap-3">
      <ol className="flex flex-col gap-1.5" aria-label="Session log">
        {[...events].reverse().map((e) => (
          <li key={e.id} className="flex gap-2 text-sm">
            <span className="w-11 shrink-0 font-mono text-xs text-muted tabular-nums">{new Date(e.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            <span className={`w-4 shrink-0 text-center ${e.kind === "moment" ? "text-warn" : e.kind === "reveal" ? "text-dm-only" : "text-muted"}`} title={e.kind}>
              {icon[e.kind] ?? "·"}
            </span>
            <div className="min-w-0 flex-1">
              {e.entity_id && !extractMentions(e.text).length && resolve(e.entity_id) && (
                <Link href={resolve(e.entity_id)!.href} className="mention mr-1">
                  {resolve(e.entity_id)!.name}:
                </Link>
              )}
              <Markdown text={e.text} resolve={resolve} className="inline" />
            </div>
          </li>
        ))}
        {events.length === 0 && <li className="text-sm text-muted">Nothing logged yet.</li>}
      </ol>
    </section>
  );
}
