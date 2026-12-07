import "server-only";
import { z } from "zod";
import { requireUser } from "@/features/worlds/data";
import { guessKind } from "./guess";

const uuid = z.uuid();

/** Inbox ideas that read like hooks: Prep's block picking and the worldbuild gaps list can offer these. */
export async function hookIdeas(worldId: string, limit = 12) {
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("entities")
    .select("id, name, body")
    .eq("world_id", uuid.parse(worldId))
    .eq("type", "inbox")
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(100);
  return (data ?? [])
    .map((r) => {
      const md = typeof (r.body as { md?: unknown } | null)?.md === "string" ? ((r.body as { md: string }).md) : "";
      return { id: r.id, name: r.name, guess: guessKind(`${r.name}\n${md}`)?.kind ?? null };
    })
    .filter((r) => r.guess === "hook")
    .slice(0, limit);
}
