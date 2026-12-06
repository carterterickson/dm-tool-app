import "server-only";
import { listEntities } from "@/features/lore/data";
import { readCalendar, parseDate } from "@/features/worldbuilding/calendar";
import { requireUser } from "@/features/worlds/data";

const strings = (v: unknown): Record<string, string> =>
  v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === "string")) : {};

/** Everything the per-entity timeline needs (T-02.06.04). */
export async function entityTimelineData(worldId: string, entityId: string) {
  const { supabase } = await requireUser();
  const [rows, { data: apps }, { data: log }] = await Promise.all([
    listEntities(worldId, { types: ["event", "calendar"] }),
    supabase.from("appearances").select("role, note, session_id").eq("entity_id", entityId).limit(500),
    supabase.from("session_events").select("kind, text, session_id, created_at").eq("entity_id", entityId).order("created_at").limit(500),
  ]);
  const ids = [...new Set([...(apps ?? []).map((a) => a.session_id), ...(log ?? []).map((l) => l.session_id)])];
  const { data: sessions } = ids.length
    ? await supabase.from("sessions").select("id, number, title, in_world_date, campaign_id").in("id", ids)
    : { data: [] };
  const calRow = rows.find((r) => r.type === "calendar");
  const calFields = strings(calRow?.fields);
  const cal = readCalendar(calFields);
  return {
    cal,
    fallbackYear: parseDate(cal, calFields.today)?.year,
    events: rows.filter((r) => r.type === "event").map((r) => ({ id: r.id, name: r.name, summary: r.summary, status: r.status, fields: strings(r.fields) })),
    sessions: sessions ?? [],
    appearances: apps ?? [],
    log: log ?? [],
  };
}
