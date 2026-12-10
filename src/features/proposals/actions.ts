"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { typeDef } from "@/features/lore/registry";
import { refuseInPreview } from "@/features/players/data";
import { requireUser } from "@/features/worlds/data";
import { appendAddition, isPitchType, mergeTags, newEntity, type Edits } from "./proposals";

const uuid = z.uuid();
const text = (max: number) => z.string().trim().min(1).max(max);
const typeKey = z.string().regex(/^[a-z][a-z_]{1,30}$/);

function fail(message: string): never {
  throw new Error(message);
}

const playPath = (campaignId: string) => `/play/${campaignId}/pitch`;

// ---- Players ----------------------------------------------------------------------------

const pitchInput = z.object({
  campaignId: uuid,
  kind: z.enum(["new", "addition"]),
  targetId: uuid.optional(),
  type: typeKey.optional(),
  name: z.string().trim().max(200).optional(),
  body: text(20000),
});

/** A player pitches new lore or an addition to a page they can see (T-10.04.01). */
export async function pitchLore(input: z.input<typeof pitchInput>) {
  const p = pitchInput.parse(input);
  await refuseInPreview(p.campaignId);
  if (p.kind === "new" && (!p.name || !p.type || !isPitchType(p.type))) fail("Give it a name and a kind");
  if (p.kind === "addition" && !p.targetId) fail("Choose the page to add to");
  const { supabase } = await requireUser();
  if (p.kind === "addition") {
    // Only a page this player can see in the wiki.
    const { data: rows } = await supabase.rpc("player_wiki", { p_campaign: p.campaignId });
    if (!rows?.some((r) => r.id === p.targetId)) fail("That page isn't in your wiki");
  }
  const { error } = await supabase.from("proposals").insert({
    campaign_id: p.campaignId,
    kind: p.kind,
    target_id: p.kind === "addition" ? p.targetId : null,
    entity_type: p.kind === "new" ? p.type : "lore",
    name: p.kind === "new" ? p.name : "",
    body: p.body,
  });
  if (error) fail(error.message);
  revalidatePath(playPath(p.campaignId));
}

/** The player revises a pitch; it goes back to the DM as waiting. */
export async function revisePitch(input: { campaignId: string; id: string; name?: string; body: string }) {
  const campaignId = uuid.parse(input.campaignId);
  await refuseInPreview(campaignId);
  const body = text(20000).parse(input.body);
  const { supabase } = await requireUser();
  const patch: { body: string; status: "pending"; name?: string } = { body, status: "pending" };
  if (input.name !== undefined) patch.name = z.string().trim().max(200).parse(input.name);
  const { error } = await supabase.from("proposals").update(patch).eq("id", uuid.parse(input.id));
  if (error) fail(error.message);
  revalidatePath(playPath(campaignId));
}

export async function withdrawPitch(input: { campaignId: string; id: string }) {
  const campaignId = uuid.parse(input.campaignId);
  await refuseInPreview(campaignId);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("proposals").delete().eq("id", uuid.parse(input.id));
  if (error) fail(error.message);
  revalidatePath(playPath(campaignId));
}

/** A comment on a proposal, from its author or the DM (T-10.04.03). */
export async function commentOnProposal(input: { campaignId: string; id: string; body: string; worldId?: string }) {
  const campaignId = uuid.parse(input.campaignId);
  await refuseInPreview(campaignId);
  const body = text(2000).parse(input.body);
  const { supabase } = await requireUser();
  const { error } = await supabase.from("proposal_comments").insert({ proposal_id: uuid.parse(input.id), campaign_id: campaignId, body });
  if (error) fail(error.message);
  revalidatePath(playPath(campaignId));
  if (input.worldId) revalidatePath(`/w/${uuid.parse(input.worldId)}/c/${campaignId}/approvals`);
}

// ---- DM -----------------------------------------------------------------------------------

const decideInput = z.object({
  worldId: uuid,
  campaignId: uuid,
  id: uuid,
  verdict: z.enum(["approved", "belief", "rejected", "changes"]),
  comment: z.string().trim().max(2000).optional(),
  name: z.string().trim().max(200).optional(),
  type: typeKey.optional(),
  body: z.string().trim().max(20000).optional(),
});

/**
 * Approve (as canon or as a rumor), ask for changes, or reject (T-06.05.02, T-10.04.05).
 * Approving writes the lore under the DM's own permissions; players never write entities.
 */
export async function decideProposal(input: z.input<typeof decideInput>) {
  const d = decideInput.parse(input);
  const { supabase } = await requireUser();
  const { data: p, error } = await supabase.from("proposals").select("*").eq("id", d.id).eq("campaign_id", d.campaignId).single();
  if (error || !p) fail(error?.message ?? "Proposal not found");
  if (d.verdict === "changes" && !d.comment) fail("Say what to change");

  let resultId: string | null = null;
  if (d.verdict === "approved" || d.verdict === "belief") {
    const edits: Edits = { name: d.name || undefined, type: d.type || undefined, body: d.body || undefined };
    if (p.kind === "new") {
      const e = newEntity(p, d.verdict, edits);
      const def = typeDef(e.type);
      if (!e.name) fail("Give it a name");
      const { data: row, error: insertError } = await supabase
        .from("entities")
        .insert({
          world_id: d.worldId,
          type: e.type,
          name: e.name,
          summary: e.summary,
          tags: e.tags,
          body: { md: e.md },
          visibility: "party",
          campaign_id: def.scope === "campaign" ? d.campaignId : null,
        })
        .select("id")
        .single();
      if (insertError) fail(insertError.message);
      resultId = row.id;
      // A player's own new character is theirs once approved (first-time review, choice 7).
      if (e.type === "pc" && p.source === "player" && p.author_id) {
        const { error: linkError } = await supabase.from("pc_players").insert({ entity_id: row.id, campaign_id: d.campaignId, user_id: p.author_id });
        if (linkError) fail(`Saved ${e.name}, but couldn't link it to its player: ${linkError.message}`);
      }
    } else {
      if (!p.target_id) fail("The page this was for is gone");
      const { data: target, error: readError } = await supabase.from("entities").select("id, body, tags").eq("id", p.target_id).single();
      if (readError || !target) fail(readError?.message ?? "The page this was for is gone");
      const body = (target.body && typeof target.body === "object" && !Array.isArray(target.body) ? target.body : {}) as Record<string, unknown>;
      const md = appendAddition(typeof body.md === "string" ? body.md : "", p, d.verdict, edits);
      const { error: updateError } = await supabase
        .from("entities")
        .update({ body: { ...body, md }, tags: mergeTags(target.tags ?? [], p, d.verdict) })
        .eq("id", target.id);
      if (updateError) fail(updateError.message);
      resultId = target.id;
    }
  }

  if (d.comment) {
    const { error: commentError } = await supabase.from("proposal_comments").insert({ proposal_id: p.id, campaign_id: d.campaignId, body: d.comment });
    if (commentError) fail(commentError.message);
  }
  const { error: saveError } = await supabase
    .from("proposals")
    .update({ status: d.verdict, result_id: resultId, decided_at: d.verdict === "changes" ? null : new Date().toISOString() })
    .eq("id", p.id);
  if (saveError) fail(saveError.message);
  revalidatePath(`/w/${d.worldId}`, "layout");
  revalidatePath(playPath(d.campaignId));
  return { resultId };
}

/** Approve several as written (T-06.05.02). Stops at the first failure and says which. */
export async function approveMany(input: { worldId: string; campaignId: string; ids: string[] }) {
  const ids = z.array(uuid).max(50).parse(input.ids);
  let done = 0;
  for (const id of ids) {
    try {
      await decideProposal({ worldId: input.worldId, campaignId: input.campaignId, id, verdict: "approved" });
      done++;
    } catch (e) {
      fail(`Approved ${done} of ${ids.length}. Then: ${e instanceof Error ? e.message : "it failed"}`);
    }
  }
  return done;
}
