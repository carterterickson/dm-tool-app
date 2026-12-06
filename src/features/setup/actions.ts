"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { splitFields, typeDef } from "@/features/lore/registry";
import { requireUser } from "@/features/worlds/data";
import { createsFor, readDraft, sessionZeroPrep, STEPS, type StepKey } from "./wizard";

const uuid = z.uuid();
const stepKey = z.enum(STEPS.map((s) => s.key) as [StepKey, ...StepKey[]]);

export type SetupResult = { created: { id: string; name: string; type: string }[]; sessionId?: string };

/**
 * Save one step of the campaign setup wizard (F-02.01). Pitch goes on the campaign;
 * truths, places, NPCs and threats become entities tagged "setup"; session zero becomes
 * the next session with the agenda as its prep sheet.
 */
export async function applySetupStep(input: { worldId: string; campaignId: string; step: string; draft: unknown }): Promise<SetupResult> {
  const worldId = uuid.parse(input.worldId);
  const campaignId = uuid.parse(input.campaignId);
  const step = stepKey.parse(input.step);
  const draft = readDraft(input.draft);
  const { supabase } = await requireUser();
  const { data: campaign } = await supabase.from("campaigns").select("id").eq("id", campaignId).eq("world_id", worldId).maybeSingle();
  if (!campaign) throw new Error("Campaign not found");
  const done = () => revalidatePath(`/w/${worldId}`, "layout");

  if (step === "pitch") {
    const { error } = await supabase.from("campaigns").update({ summary: draft.pitch.trim().slice(0, 300) }).eq("id", campaignId);
    if (error) throw new Error(error.message);
    done();
    return { created: [] };
  }

  if (step === "name") {
    const name = draft.name.trim().slice(0, 120);
    if (!name) return { created: [] };
    const { error } = await supabase.from("campaigns").update({ name }).eq("id", campaignId);
    if (error) throw new Error(error.message);
    // The top bar's campaign switcher lists names, so refresh the whole app layout.
    revalidatePath("/", "layout");
    return { created: [] };
  }

  if (step === "zero") {
    // The wizard remembers finished steps only in this browser, so a second device
    // can run the step again. Reuse the session zero that already exists.
    const { data: existing } = await supabase.from("sessions").select("id").eq("campaign_id", campaignId).eq("title", "Session zero").limit(1).maybeSingle();
    if (existing) return { created: [], sessionId: existing.id };
    const agenda = draft.agenda.map((a) => a.trim().slice(0, 200)).filter(Boolean);
    const { data: last } = await supabase.from("sessions").select("number").eq("campaign_id", campaignId).order("number", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await supabase
      .from("sessions")
      .insert({ campaign_id: campaignId, number: (last?.number ?? 0) + 1, title: "Session zero", prep: sessionZeroPrep(agenda) })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    done();
    return { created: [], sessionId: data.id };
  }

  const all = createsFor(step, draft);
  if (!all.length) return { created: [] };
  // Same reason: skip entries this world already has (same type and name), so running
  // a step again on another device doesn't make duplicates.
  const { data: have, error: haveError } = await supabase
    .from("entities")
    .select("id, name, type, campaign_id")
    .eq("world_id", worldId)
    .is("archived_at", null)
    .in("name", all.map((c) => c.name.slice(0, 200)));
  if (haveError) throw new Error(haveError.message);
  const key = (type: string, name: string) => `${type}\u0000${name.slice(0, 200).trim().toLowerCase()}`;
  // Campaign-scoped types (threats) only match inside this campaign; another campaign
  // in the same world can have its own front with the same name.
  const mine = (have ?? []).filter((e) => typeDef(e.type).scope !== "campaign" || e.campaign_id === campaignId);
  const known = new Map(mine.map((e) => [key(e.type, e.name), { id: e.id, name: e.name, type: e.type }]));
  const creates = all.filter((c) => !known.has(key(c.type, c.name)));
  const kept = all.flatMap((c) => known.get(key(c.type, c.name)) ?? []);
  if (!creates.length) return { created: kept };
  const rows = creates.map((c) => {
    const f = splitFields(c.type, c.fields);
    return {
      row: {
        world_id: worldId,
        campaign_id: typeDef(c.type).scope === "campaign" ? campaignId : null,
        type: c.type,
        name: c.name.slice(0, 200),
        summary: c.summary.slice(0, 500),
        tags: c.tags,
        fields: f.open,
        status: c.type === "front" ? "active" : "",
      },
      dm: f.dm,
    };
  });
  const { data, error } = await supabase.from("entities").insert(rows.map((r) => r.row)).select("id, name, type");
  if (error) throw new Error(error.message);
  const secrets = data.flatMap((e, i) => (Object.keys(rows[i].dm).length ? [{ entity_id: e.id, world_id: worldId, body: { md: "", fields: rows[i].dm } }] : []));
  if (secrets.length) {
    const s = await supabase.from("entity_secrets").insert(secrets);
    if (s.error) throw new Error(s.error.message);
  }
  done();
  return { created: [...kept, ...data] };
}
