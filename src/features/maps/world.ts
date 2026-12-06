// World and region maps (F-08.01). Pure, unit-tested.

import type { Pt } from "./geometry";

export type Layer = "places" | "political" | "travel" | "secrets" | "party";
export const LAYERS: { key: Layer; label: string }[] = [
  { key: "places", label: "Places" },
  { key: "political", label: "Political" },
  { key: "travel", label: "Travel routes" },
  { key: "secrets", label: "DM secrets" },
  { key: "party", label: "Party path" },
];

type Base = { id: string; label: string; color: string; layer: Layer; visibility: "dm" | "party"; entityId?: string };
export type Pin = Base & { kind: "pin"; at: Pt; icon: string; childMapId?: string };
export type Region = Base & { kind: "region"; points: Pt[] };
export type Route = Base & { kind: "route"; points: Pt[] };
export type PartyMarker = Base & { kind: "party"; at: Pt; trail: Pt[] };
export type Feature = Pin | Region | Route | PartyMarker;

export const PIN_ICONS = ["●", "★", "⚑", "⌂", "♜", "☠", "⚔", "✚", "?"] as const;

export function readFeatures(raw: unknown): Feature[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((f): f is Feature => {
    if (!f || typeof f !== "object" || typeof f.id !== "string") return false;
    if (f.kind === "pin" || f.kind === "party") return !!f.at && Number.isFinite(f.at.x) && Number.isFinite(f.at.y);
    if (f.kind === "region") return Array.isArray(f.points) && f.points.length >= 3;
    if (f.kind === "route") return Array.isArray(f.points) && f.points.length >= 2;
    return false;
  });
}

/** Scale: miles per 100 image pixels (set once with the ruler). */
export function pathMiles(points: Pt[], milesPer100px: number): number {
  let px = 0;
  for (let i = 1; i < points.length; i++) px += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return (px / 100) * milesPer100px;
}

/** Days of travel at the 2024 overland paces, plus a sailing ship (2 mph, 24 hours). */
export function travelDays(miles: number): { foot: number; fast: number; ship: number } {
  const r = (n: number) => Math.round(n * 10) / 10;
  return { foot: r(miles / 24), fast: r(miles / 30), ship: r(miles / 48) };
}

/** What the TV may show: party-visible features on shown layers, never the secrets layer. */
export function tvFeatures(features: Feature[], shown: Set<Layer>): Feature[] {
  return features
    .filter((f) => f.visibility === "party" && f.layer !== "secrets" && shown.has(f.layer))
    .map((f) => ({ ...f, entityId: undefined, ...(f.kind === "pin" ? { childMapId: undefined } : {}) }) as Feature);
}

/**
 * The party marker follows the campaign's current place (T-08.01.07): when a pin is linked to
 * that place and the marker isn't on it, the marker moves there and keeps its trail. Returns the
 * same array when nothing changes.
 */
export function followPlace(features: Feature[], placeId: string | null | undefined): Feature[] {
  if (!placeId) return features;
  const pin = features.find((f): f is Pin => f.kind === "pin" && f.entityId === placeId);
  if (!pin) return features;
  const marker = features.find((f): f is PartyMarker => f.kind === "party");
  if (!marker) return [...features, { id: "y-party", kind: "party", at: pin.at, trail: [], label: "Party", color: "#4a9eff", layer: "party", visibility: "party" }];
  if (marker.at.x === pin.at.x && marker.at.y === pin.at.y) return features;
  return features.map((f) => (f === marker ? { ...marker, at: pin.at, trail: [...marker.trail, marker.at].slice(-200) } : f));
}

/** The pin under a point that is linked to a place, if any. */
export function placePin(features: Feature[], id: string | null | undefined): Pin | undefined {
  const f = features.find((x) => x.id === id);
  return f && f.kind === "pin" && f.entityId ? f : undefined;
}
