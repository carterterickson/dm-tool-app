// What the entry's page already knows, so nobody types it twice. Pure and tested.
// Only public fields: DM-only fields (registry `dm: true`) never reach a brief players see.
import { typeDef } from "@/features/lore/registry";

/** Fields that describe how something looks or what it is. Links, stats and plot stay out. */
const LOOK_KEYS = ["role", "like", "voice", "rank", "aspects", "does", "rarity", "statblock", "habitat", "domains", "symbol"];

export type EntrySnapshot = { type: string; name: string; summary?: string | null; fields?: Record<string, unknown> | null };

/** Public facts from the page, in a stable order, label → text. */
export function entryContext(e: EntrySnapshot): { label: string; text: string }[] {
  const def = typeDef(e.type);
  const out: { label: string; text: string }[] = [];
  if (e.summary?.trim()) out.push({ label: "Summary", text: e.summary.trim().slice(0, 500) });
  for (const key of LOOK_KEYS) {
    const f = def.fields.find((x) => x.key === key);
    if (!f || f.dm) continue;
    const v = e.fields?.[key];
    const text = Array.isArray(v) ? v.join(", ") : typeof v === "string" ? v : "";
    if (text.trim()) out.push({ label: f.label, text: text.replace(/\s*\n\s*/g, "; ").trim().slice(0, 500) });
  }
  return out;
}
