"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { advance, formatDate, parseDate, PRESETS, readCalendar } from "./calendar";

const uuid = z.uuid();
const step = z.object({ amount: z.number().int().min(-10000).max(10000), unit: z.enum(["days", "weeks", "months", "years"]) });

/** Moves a calendar's "today" (T-02.07.04). Returns the new date text. */
export async function advanceToday(input: { worldId: string; calendarId: string; amount: number; unit: string }) {
  const worldId = uuid.parse(input.worldId);
  const calendarId = uuid.parse(input.calendarId);
  const s = step.parse({ amount: input.amount, unit: input.unit });
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("entities").select("fields").eq("id", calendarId).eq("type", "calendar").single();
  if (error) throw new Error(error.message);
  const fields = (data.fields ?? {}) as Record<string, string>;
  const cal = readCalendar(fields);
  const today = parseDate(cal, fields.today) ?? { year: 1, month: 0, day: 1 };
  const next = formatDate(cal, advance(cal, today, s));
  const { error: upError } = await supabase.from("entities").update({ fields: { ...fields, today: next } }).eq("id", calendarId);
  if (upError) throw new Error(upError.message);
  revalidatePath(`/w/${worldId}/build`, "layout");
  return next;
}

/** Creates a calendar from a preset (T-02.07.02). */
export async function createCalendar(input: { worldId: string; preset: string; year?: number }) {
  const worldId = uuid.parse(input.worldId);
  const preset = PRESETS[input.preset];
  if (!preset) throw new Error("Unknown preset");
  const cal = readCalendar(preset.fields);
  const year = Number.isInteger(input.year) ? input.year! : 1;
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("entities")
    .insert({ world_id: worldId, type: "calendar", name: "Calendar", summary: preset.label, fields: { ...preset.fields, today: formatDate(cal, { year, month: 0, day: 1 }) } })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  revalidatePath(`/w/${worldId}/build`, "layout");
  return data.id;
}
