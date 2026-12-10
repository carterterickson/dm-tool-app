// What the TV shows (F-08.05, F-05.09). Everything here is built in the DM's browser and is
// player-safe by construction: the TV never receives DM notes, hidden tokens, tokens under
// fog, exact HP, or unrevealed map pixels (the map arrives as a pre-fogged frame). ADR 0008.

import { current, order, type CombatState } from "@/features/combat/combat";
import type { Grid } from "@/features/maps/geometry";
import type { Feature } from "@/features/maps/world";
import type { HandoutContent } from "@/features/handouts/handout-view";
import { bloodLevel, type TvTurn } from "@/features/maps/fight";
import { hpBand, isRevealed, tokenColor, type Drawing, type MapState } from "@/features/maps/state";

export type TvToken = {
  id: string;
  name: string;
  x: number;
  y: number;
  cells: number;
  color: string;
  img?: string;
  active?: boolean;
  band?: "healthy" | "bloodied" | "down";
  /** How bloody it looks, 0 (unhurt) to 5 (down): players see wounds, never HP (Dec 10 pick). */
  blood?: number;
  /** In the fight: the TV letters it the same way as the DM's list. */
  combatantId?: string;
  /** Conditions shown as badges on the token. */
  conds?: string[];
};

export type InitiativeRow = { name: string; side: "pc" | "foe" | "ally"; active: boolean; band: "healthy" | "bloodied" | "down" };

/** Atmosphere drawn over a title card or picture on the TV (personality pass #55). */
export type Weather = "rain" | "fog" | "embers";
export const WEATHERS: { key: Weather; label: string }[] = [
  { key: "rain", label: "Rain" },
  { key: "fog", label: "Fog" },
  { key: "embers", label: "Embers" },
];

export type DisplayScene =
  | { mode: "blackout" }
  | { mode: "title"; title: string; subtitle?: string; weather?: Weather }
  /** `pan`: drift slowly across the picture (a living scene) instead of holding still. */
  | { mode: "image"; src: string; caption?: string; pan?: boolean; weather?: Weather }
  | { mode: "handout"; handout: HandoutContent }
  /** A finished 3D model turning slowly (3D model requests, Dec 7 2026). `src` is a signed .glb URL. */
  | { mode: "model"; src: string; caption?: string; poster?: string }
  | { mode: "initiative"; round: number; rows: InitiativeRow[] }
  | {
      mode: "map";
      mapId: string;
      /** Frame version; the frame itself travels separately as a Blob. */
      frame: number;
      width: number;
      height: number;
      grid: Grid;
      tokens: TvToken[];
      drawings?: Drawing[];
      /** World maps: party-visible pins, regions, routes and the party marker. */
      features?: Feature[];
      /** Part of the map the TV shows (image pixels); whole map when absent. */
      view?: { x: number; y: number; w: number; h: number };
      /** Middle of the DM's view (image pixels): a TV at true size centres here (#434). Sent only
       * when the DM picks 1-inch squares; otherwise the TV shows `view` (or the whole map). */
      center?: { x: number; y: number };
      /** The DM's ruler and spell area, so players see the ruling (#515). */
      marks?: TvMarks;
      /** Turn order flags across the top, hidden creatures left out (Dec 10 pick). */
      turns?: TvTurn[];
    };

/** Rulings drawn on the TV: a ruler with its distance, and a spell area. */
export type TvMarks = {
  measure?: { a: { x: number; y: number }; b: { x: number; y: number }; feet: number };
  area?: { circle?: { c: { x: number; y: number }; r: number }; poly?: { x: number; y: number }[] };
};

/** What part of the map the TV shows. */
export type TvFit = "view" | "true" | "whole";

export type DisplayMessage =
  | { type: "scene"; scene: DisplayScene; at: number }
  | { type: "frame"; mapId: string; frame: number; blob: Blob; width: number; height: number }
  | { type: "ping"; x: number; y: number; at: number }
  /** A TV opening or reloading. `trueSize`: the TV is at 1 cell = 1 inch and shows this many inches. */
  | { type: "hello"; trueSize?: { w: number; h: number } | null }
  /** The DM's page opening: any TV answers with hello. */
  | { type: "ask" }
  /** The TV's true-size state, sent with every scene it gets so a DM page that opened late still knows (#434). */
  | { type: "size"; trueSize: { w: number; h: number } | null };

export const CHANNEL = "dm-tool-display";

/** Initiative for the TV: names, turn, and a health band instead of numbers (T-05.09.02). */
export function tvInitiative(combat: CombatState, opts: { hideFoeNames?: boolean } = {}): DisplayScene {
  const now = current(combat);
  let foe = 0;
  return {
    mode: "initiative",
    round: combat.round,
    rows: order(combat)
      .filter((c) => !c.dead || c.side !== "foe")
      .map((c) => ({
        name: c.side === "foe" && opts.hideFoeNames ? `Enemy ${++foe}` : c.name,
        side: c.side,
        active: c.id === now?.id,
        band: hpBand(c.hp, c.hpMax),
      })),
  };
}

/** Tokens the players may see: not hidden, standing on revealed ground. */
export function tvTokens(state: MapState, combat?: CombatState | null): TvToken[] {
  const active = combat ? current(combat)?.id : undefined;
  const byId = new Map((combat?.combatants ?? []).map((c) => [c.id, c]));
  return state.tokens
    .filter((t) => !t.hidden && isRevealed(state.fog, t))
    .map((t) => {
      const c = t.combatantId ? byId.get(t.combatantId) : undefined;
      return {
        id: t.id,
        name: t.name,
        x: t.x,
        y: t.y,
        cells: t.cells,
        color: tokenColor(t),
        img: t.img?.startsWith("blob:") ? undefined : t.img,
        active: !!c && c.id === active,
        band: c ? hpBand(c.hp, c.hpMax) : undefined,
        blood: c ? bloodLevel(c.hp, c.hpMax) : undefined,
        combatantId: c ? t.combatantId : undefined,
        conds: c?.conditions.length ? c.conditions.map((x) => x.name) : undefined,
      };
    });
}

/** Whiteboard drawings for the TV: everything not marked DM only. */
export const tvDrawings = (state: MapState): Drawing[] => state.drawings.filter((d) => !d.dmOnly);
