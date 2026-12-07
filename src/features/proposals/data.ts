import "server-only";
import { previewing } from "@/features/players/data";
import { requireUser } from "@/features/worlds/data";
import { withComments } from "./proposals";

/** Every proposal in a campaign, for the DM's inbox. RLS limits it to the campaign's DM. */
export async function dmProposals(campaignId: string) {
  const { supabase } = await requireUser();
  const [{ data: rows, error }, { data: comments }] = await Promise.all([
    supabase.from("proposals").select("*").eq("campaign_id", campaignId).order("created_at", { ascending: false }).limit(300),
    supabase.from("proposal_comments").select("*").eq("campaign_id", campaignId).order("created_at").limit(2000),
  ]);
  if (error) throw new Error(error.message);
  const targets = [...new Set(rows.flatMap((r) => [r.target_id, r.result_id]).filter((x): x is string => !!x))];
  const sessions = [...new Set(rows.map((r) => r.session_id).filter((x): x is string => !!x))];
  const [{ data: names }, { data: nums }] = await Promise.all([
    targets.length ? supabase.from("entities").select("id, name").in("id", targets) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    sessions.length ? supabase.from("sessions").select("id, number").in("id", sessions) : Promise.resolve({ data: [] as { id: string; number: number }[] }),
  ]);
  return withComments(rows, comments ?? [], {
    names: Object.fromEntries((names ?? []).map((n) => [n.id, n.name])),
    sessions: Object.fromEntries((nums ?? []).map((s) => [s.id, s.number])),
  });
}

/** How many proposals wait for the DM; 0 when the table can't be read. */
export async function pendingCount(campaignId: string) {
  const { supabase } = await requireUser();
  const { count } = await supabase.from("proposals").select("id", { count: "exact", head: true }).eq("campaign_id", campaignId).eq("status", "pending");
  return count ?? 0;
}

/** My own pitches in a campaign, with the DM's comments. */
export async function myPitches(campaignId: string) {
  const { supabase, user } = await requireUser();
  const as = await previewing(campaignId);
  const { data: rows, error } = await supabase
    .from("proposals")
    .select("*")
    .eq("campaign_id", campaignId)
    .eq("author_id", as ?? user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  const ids = rows.map((r) => r.id);
  const { data: comments } = ids.length ? await supabase.from("proposal_comments").select("*").in("proposal_id", ids).order("created_at") : { data: [] };
  return withComments(rows, comments ?? []);
}
