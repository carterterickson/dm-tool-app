import "server-only";
import { requireUser } from "@/features/worlds/data";
import type { BlockStart } from "./block-flow";

/** An Inbox idea as the flow's start (Stage 9): job Hook, its first line as the name, the rest as the line. */
export async function startFromIdea(worldId: string, id: string | string[] | undefined): Promise<BlockStart | undefined> {
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id)) return undefined;
  const { supabase } = await requireUser();
  const { data } = await supabase.from("entities").select("id, name, body").eq("id", id).eq("world_id", worldId).eq("type", "inbox").maybeSingle();
  if (!data) return undefined;
  const md = typeof (data.body as { md?: unknown } | null)?.md === "string" ? (data.body as { md: string }).md : "";
  const rest = md.split("\n").slice(md.startsWith(data.name) ? 1 : 0).join(" ").replace(/\s+/g, " ").trim();
  return { job: "hook", name: data.name.slice(0, 200), summary: rest.slice(0, 500), from: data.id };
}
