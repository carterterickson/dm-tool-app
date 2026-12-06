"use server";

import { z } from "zod";
import { getUser } from "@/lib/supabase/server";
import { entriesById, otherPrintings } from "./data";
import type { HomebrewKind } from "./homebrew";

type Copy = { kind: HomebrewKind; name: string; data: Record<string, unknown>; from?: string };

/**
 * Any Library entry the DM can see (SRD or their own book), to copy into a homebrew editor.
 * A book entry that holds only its name and page borrows the full text from another
 * printing (usually the SRD), so "Ogre" from the Monster Manual index still copies.
 */
export async function entryToCopy(id: string): Promise<Copy | { error: string }> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { error: "Unknown entry." };
  if (!(await getUser())) return { error: "Sign in first." };
  const e = (await entriesById([parsed.data])).get(parsed.data);
  if (!e) return { error: "Unknown entry." };
  if (e.kind !== "creature" && e.kind !== "spell" && e.kind !== "magic_item") return { error: "Only monsters, spells and items can be copied." };
  if (e.data) return { kind: e.kind, name: e.name, data: e.data };
  const others = await otherPrintings(e);
  const full = [...(await entriesById(others.map((o) => o.id))).values()].find((o) => o.data);
  if (full?.data) return { kind: e.kind, name: e.name, data: full.data, from: full.source };
  return { error: `Your book only lists ${e.name}'s name and page, and no other book in your Library has its full text. Start from a blank ${e.kind === "creature" ? "monster" : e.kind === "spell" ? "spell" : "item"} instead.` };
}
