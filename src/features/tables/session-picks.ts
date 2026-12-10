// What's been drawn from random tables this game session, per world, on this device (review #511).
// A session is one game night: it starts with the first draw and ends 12 hours later or when the
// DM presses "Start fresh". Memory is the source of truth; localStorage is a best-effort copy.

import { NO_PICKS, type SessionPicks } from "./random";

const HOURS = 12;
type Stored = SessionPicks & { since: number };
const memory = new Map<string, Stored>();
const listeners = new Set<() => void>();
const key = (worldId: string) => `dmtool:picks:${worldId}`;
const EMPTY: Stored = { ...NO_PICKS, since: 0 };

function fresh(s: Stored | undefined, now = Date.now()): Stored {
  return s && s.since && now - s.since < HOURS * 3600_000 ? s : EMPTY;
}

export function readPicks(worldId: string): Stored {
  const hit = memory.get(worldId);
  if (hit) return fresh(hit);
  let s = EMPTY;
  try {
    const parsed = JSON.parse(localStorage.getItem(key(worldId)) ?? "null");
    if (parsed && typeof parsed.since === "number" && parsed.used && Array.isArray(parsed.results)) s = parsed;
  } catch {
    /* blocked or bad data: start fresh */
  }
  s = fresh(s);
  memory.set(worldId, s);
  return s;
}

export function writePicks(worldId: string, picks: SessionPicks | null) {
  const cur = readPicks(worldId);
  const s: Stored = picks ? { ...picks, since: cur.since || Date.now() } : EMPTY;
  memory.set(worldId, s);
  try {
    if (picks) localStorage.setItem(key(worldId), JSON.stringify(s));
    else localStorage.removeItem(key(worldId));
  } catch {
    /* a convenience */
  }
  listeners.forEach((l) => l());
}

export const subscribePicks = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const EMPTY_PICKS = EMPTY;
