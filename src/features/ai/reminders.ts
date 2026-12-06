"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readPrep } from "@/features/sessions/prep";
import { requireUser } from "@/features/worlds/data";
import { runAi } from "./client";
import { campaignSources, dmCampaign, type StoredReminder } from "./data";
import { buildPassages, formatPassages, resolveCitations } from "./retrieve";
import { reminderPool, sourceHref } from "./reminders-pick";

const SYSTEM = `You help a tabletop DM prepare for their next session by spotting things from earlier sessions they might forget.
Look at the next session's prep and at the campaign notes provided. Pick up to 6 reminders that matter for this session: debts and promises owed, open threads, consequences coming due, secrets not yet revealed that fit the planned scenes, NPCs the party will likely meet again, things a player character cares about.
Rules:
- Use only facts in the passages. Never invent names or events.
- Each reminder is one short sentence the DM can act on, like "The party still owes Varn 50 gold for the repaired shield."
- Say in "why" how it connects to the next session, in one sentence.
- Cite the passages each reminder comes from by ref, like E3 or L12.
- Skip anything already obvious from the prep itself. Fewer good reminders beat six weak ones.`;

const resultSchema = z.object({
  reminders: z.array(
    z.object({
      text: z.string().describe("One sentence, under 200 characters."),
      why: z.string().describe("One sentence: why it matters next session."),
      refs: z.array(z.string()).describe("Passage refs this comes from."),
    }),
  ),
});

const input = z.object({ campaignId: z.uuid(), sessionId: z.uuid() });

export type RemindersResult = { ok: true; reminders: StoredReminder[]; cost: number } | { ok: false; error: string };

/** Relevance pass over threads, consequences, secrets and old logs for the next session (T-11.04.01). */
export async function findReminders(raw: z.input<typeof input>): Promise<RemindersResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Pick a session first." };
  const { campaignId, sessionId } = parsed.data;
  const campaign = await dmCampaign(campaignId);
  if (!campaign) return { ok: false, error: "Only the campaign's DM can do this." };
  const { supabase } = await requireUser();
  const { data: session } = await supabase.from("sessions").select("id, number, title, prep, location_id, campaign_id").eq("id", sessionId).maybeSingle();
  if (!session || session.campaign_id !== campaignId) return { ok: false, error: "That session isn't in this campaign." };

  const sources = await campaignSources(campaign.worldId, campaignId);
  const all = await supabase.from("sessions").select("id, number").eq("campaign_id", campaignId);
  const prep = readPrep(session.prep);
  const prepText = prep.sections
    .filter((s) => s.items.length)
    .map((s) => `${s.title}:\n${s.items.map((i) => `- ${i.text}`).join("\n")}`)
    .join("\n");
  const location = sources.entities.find((e) => e.id === session.location_id);
  const pcs = sources.entities.filter((e) => e.type === "pc" && e.status !== "retired" && e.status !== "dead").map((e) => e.name);
  const focus = [session.title, prepText, location?.name ?? "", pcs.join(" "), "owes debt promised favor revenge"].join(" ");

  const passages = reminderPool(buildPassages(sources, "dm"), { entities: sources.entities, sessions: all.data ?? [], sessionNumber: session.number, focus });
  if (!passages.length) return { ok: false, error: "No earlier notes yet. Reminders come from past sessions, threads and secrets." };

  const res = await runAi({
    feature: "reminders",
    campaignId,
    system: SYSTEM,
    prompt: [
      `Campaign: ${campaign.name}. Next session: ${session.number}${session.title ? ` "${session.title}"` : ""}.`,
      location ? `The party is at ${location.name}.` : "",
      pcs.length ? `Player characters: ${pcs.join(", ")}.` : "",
      prepText ? `Prep so far:\n${prepText}` : "No prep written yet.",
      `<passages>\n${formatPassages(passages)}\n</passages>`,
    ].filter(Boolean).join("\n\n"),
    schema: resultSchema,
    effort: "low",
    maxTokens: 4000,
  });
  if (!res.ok) return res;

  const rows = res.data.reminders.slice(0, 6).flatMap((r) => {
    const cites = resolveCitations(r.refs.map((ref) => ({ ref: ref.replace(/[[\]\s]/g, "") })), passages);
    if (!cites.length || !r.text.trim()) return [];
    const seen = new Set<string>();
    const sourcesOut = cites
      .filter((c) => !seen.has(c.passage.kind + c.passage.id) && seen.add(c.passage.kind + c.passage.id))
      .map((c) => ({ kind: c.passage.kind, id: c.passage.id, label: c.passage.label, href: sourceHref(c.passage, campaign.worldId, campaignId) }));
    return [{ campaign_id: campaignId, session_id: sessionId, text: r.text.trim().slice(0, 600), why: r.why.trim().slice(0, 600), sources: sourcesOut }];
  });

  // A fresh pass replaces this session's untouched reminders; snoozed and done ones stay.
  await supabase.from("ai_reminders").delete().eq("session_id", sessionId).eq("status", "open");
  const ins = rows.length ? await supabase.from("ai_reminders").insert(rows).select("id, session_id, text, why, sources, status") : { data: [], error: null };
  if (ins.error) return { ok: false, error: ins.error.message };
  revalidatePath(`/w/${campaign.worldId}/c/${campaignId}/s/${sessionId}`);
  return { ok: true, reminders: (ins.data ?? []) as StoredReminder[], cost: res.cost };
}

const statusInput = z.object({ id: z.uuid(), status: z.enum(["done", "dismissed", "snoozed", "open"]), sessionId: z.uuid().optional() });

/** Done, dismiss or snooze a reminder card (T-11.04.02). Snoozed ones come back on the next session's prep. */
export async function setReminderStatus(raw: z.input<typeof statusInput>): Promise<{ ok: boolean; error?: string }> {
  const parsed = statusInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Unknown reminder." };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("ai_reminders").update({
      status: parsed.data.status,
      updated_at: new Date().toISOString(),
      // Snoozing moves it to the session it was snoozed on, so it comes back the session after.
      ...(parsed.data.status === "snoozed" && parsed.data.sessionId ? { session_id: parsed.data.sessionId } : {}),
    }).eq("id", parsed.data.id);
  return error ? { ok: false, error: error.message } : { ok: true };
}
