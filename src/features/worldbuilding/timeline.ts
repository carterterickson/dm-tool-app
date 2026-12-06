// History timeline (F-02.06). Pure, so it is unit-tested.

import { era, parseDate, toDay, type Calendar, type CDate } from "./calendar";

export type TimelineEvent = { id: string; name: string; summary: string; status: string; fields: Record<string, string> };
export type TimelineSession = { id: string; number: number; title: string; in_world_date: string; campaign_id: string };

export type Item = {
  id: string;
  kind: "event" | "session";
  name: string;
  summary: string;
  status: string;
  start: CDate;
  end: CDate | null;
  day: number;
  placeId?: string;
  campaignId?: string;
};

export type Zoom = "century" | "decade" | "year" | "month";

/** Events and sessions placed on the calendar, oldest first. Undated ones are returned apart. */
export function buildTimeline(cal: Calendar, events: TimelineEvent[], sessions: TimelineSession[], fallbackYear?: number) {
  const items: Item[] = [];
  const undated: { id: string; name: string; kind: "event" | "session" }[] = [];
  for (const e of events) {
    const start = parseDate(cal, e.fields.date, fallbackYear) ?? yearOnly(e.fields.date);
    if (!start) {
      undated.push({ id: e.id, name: e.name, kind: "event" });
      continue;
    }
    const end = parseDate(cal, e.fields.end, start.year) ?? yearOnly(e.fields.end);
    items.push({ id: e.id, kind: "event", name: e.name, summary: e.summary, status: e.status, start, end, day: toDay(cal, start), placeId: e.fields.place || undefined });
  }
  for (const s of sessions) {
    const name = `Session ${s.number}${s.title ? `: ${s.title}` : ""}`;
    const start = parseDate(cal, s.in_world_date, fallbackYear);
    if (!start) {
      if (s.in_world_date) undated.push({ id: s.id, name, kind: "session" });
      continue;
    }
    items.push({ id: s.id, kind: "session", name, summary: "", status: "played", start, end: null, day: toDay(cal, start), campaignId: s.campaign_id });
  }
  items.sort((a, b) => a.day - b.day || (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "event" ? -1 : 1));
  return { items, undated };
}

/** "1203" alone means the start of that year. */
function yearOnly(text: string | undefined): CDate | null {
  const m = (text ?? "").trim().match(/^(-?\d{1,6})$/);
  return m ? { year: Number(m[1]), month: 0, day: 1 } : null;
}

export function bucketOf(item: Item, zoom: Zoom, cal: Calendar): string {
  const y = item.start.year;
  if (zoom === "century") {
    const c = Math.floor(y / 100) * 100;
    return `${c}–${c + 99}`;
  }
  if (zoom === "decade") {
    const d = Math.floor(y / 10) * 10;
    return `${d}–${d + 9}`;
  }
  if (zoom === "year") return String(y);
  return `${cal.months[item.start.month]?.name ?? "?"} ${y}`;
}

export type Group = { era: string | null; bucket: string; items: Item[] };

/** Groups items by era, then by zoom bucket, keeping order. */
export function groupTimeline(items: Item[], zoom: Zoom, cal: Calendar): Group[] {
  const out: Group[] = [];
  for (const it of items) {
    const e = era(cal, it.start.year)?.name ?? null;
    const b = bucketOf(it, zoom, cal);
    const last = out.at(-1);
    if (last && last.bucket === b && last.era === e) last.items.push(it);
    else out.push({ era: e, bucket: b, items: [it] });
  }
  return out;
}

/** Picks a zoom that gives a readable number of groups. */
export function autoZoom(items: Item[]): Zoom {
  if (items.length < 2) return "year";
  const span = items.at(-1)!.start.year - items[0].start.year;
  return span > 300 ? "century" : span > 40 ? "decade" : span > 2 ? "year" : "month";
}

/** Events about one entity (T-02.06.04): it is the place, or @-mentioned in “who”. */
export function aboutEntity(events: TimelineEvent[], id: string) {
  return events.filter((e) => e.fields.place === id || (e.fields.who ?? "").includes(`](${id})`));
}
