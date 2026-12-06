import "server-only";
import { redirect } from "next/navigation";
import { createClient, getUser } from "@/lib/supabase/server";

/** Signed-in Supabase client, or a redirect to sign in. Shared across one request. */
export async function requireUser() {
  const [supabase, user] = await Promise.all([createClient(), getUser()]);
  if (!user) redirect("/login");
  return { supabase, user };
}

export async function listWorlds() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("worlds")
    // Sessions (id, number, status) let the Run and Prep tabs link straight to the right session.
    .select("id, name, summary, archived_at, campaigns(id, name, archived_at, sessions(id, number, status))")
    .order("created_at")
    .order("created_at", { referencedTable: "campaigns" });
  if (error) throw new Error(error.message);
  return data;
}

/** One world with its campaigns, or null if it doesn't exist or isn't visible. */
export async function getWorld(worldId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("worlds")
    .select(
      "id, name, summary, archived_at, campaigns(id, name, summary, archived_at, created_at)",
    )
    .eq("id", worldId)
    .order("created_at", { referencedTable: "campaigns" })
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** The world opened last (for the shell on pages outside a world, like Library). */
export async function defaultWorldId(): Promise<string | null> {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("profiles").select("default_world_id").eq("id", user.id).maybeSingle();
  return data?.default_world_id ?? null;
}

/** Remember the world Carter opened last, for the dashboard. */
export async function rememberWorld(worldId: string) {
  const { supabase, user } = await requireUser();
  await supabase
    .from("profiles")
    .update({ default_world_id: worldId })
    .eq("id", user.id);
}
