import "server-only";
import type { CompendiumKind } from "@/features/compendium/entry";
import { createClient } from "@/lib/supabase/server";

/**
 * Books and rules for players: what the database lets them read (the free 5e rules, never the
 * DM's own books, which RLS keeps to their owner). Creatures stay out: stat blocks spoil fights.
 */
export const PLAYER_RULE_KINDS = [
  "condition",
  "rule",
  "spell",
  "magic_item",
  "equipment",
  "feat",
  "background",
  "species",
] as const satisfies readonly CompendiumKind[];
export type PlayerRuleKind = (typeof PLAYER_RULE_KINDS)[number];

export const RULE_SHELVES: { kind: PlayerRuleKind; label: string }[] = [
  { kind: "condition", label: "Conditions" },
  { kind: "rule", label: "Rules" },
  { kind: "spell", label: "Spells" },
  { kind: "magic_item", label: "Magic items" },
  { kind: "equipment", label: "Equipment" },
  { kind: "feat", label: "Feats" },
  { kind: "species", label: "Species" },
  { kind: "background", label: "Backgrounds" },
];

export const readRuleKind = (v: unknown): PlayerRuleKind | null =>
  (PLAYER_RULE_KINDS as readonly string[]).includes(String(v))
    ? (v as PlayerRuleKind)
    : null;

export type RuleHit = {
  id: string;
  kind: string;
  name: string;
  summary: string;
};

/** Search the rules a player can read. */
export async function searchRules(
  q: string,
  kind: PlayerRuleKind | null,
): Promise<RuleHit[]> {
  const query = q.trim().slice(0, 60);
  if (query.length < 2) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("search_compendium", {
    q: query,
    kinds: kind ? [kind] : [...PLAYER_RULE_KINDS],
    max_results: 30,
  });
  const seen = new Set<string>();
  return (data ?? []).flatMap((r) => {
    const key = `${r.kind}:${r.name.toLowerCase()}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ id: r.id, kind: r.kind, name: r.name, summary: r.summary }];
  });
}

/** One shelf, A to Z (conditions, spells…). */
export async function rulesShelf(
  kind: PlayerRuleKind,
  limit = 500,
): Promise<RuleHit[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("compendium_entries")
    .select("id, kind, name, summary")
    .eq("kind", kind)
    .order("name")
    .limit(limit);
  const seen = new Set<string>();
  return (data ?? []).filter((r) =>
    seen.has(r.name.toLowerCase())
      ? false
      : (seen.add(r.name.toLowerCase()), true),
  );
}

/**
 * Of these entries, the shared ones (no owner): the free rules every player may read. Anyone's own
 * books stay out, including the DM's while they preview the portal as a player (RLS would let them through).
 */
export async function publicIds(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const supabase = await createClient();
  const { data } = await supabase.from("compendium_entries").select("id").in("id", ids.slice(0, 100)).is("owner_id", null);
  return new Set((data ?? []).map((r) => r.id));
}
