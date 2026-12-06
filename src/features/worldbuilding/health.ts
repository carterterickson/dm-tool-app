// World health (F-02.11): what to fill in next, not just what's empty. Pure, so it is unit-tested.

import { typeDef } from "@/features/lore/registry";
import { MENTION } from "@/lib/markdown";

export type HealthRow = { id: string; name: string; type: string; summary: string; fields: Record<string, string> };
export type Link = { source_id: string; target_id: string };

/** Types that are fine on their own (settings, logs, tools). */
const SOLO = new Set(["inbox", "calendar", "setting", "loot", "mood", "contradiction", "house_rule", "treasure_table", "pc", "lore"]);

/** Filled template fields plus the summary. DM-only fields live elsewhere, so the caller can add them. */
export function filledCount(row: HealthRow): number {
  const def = typeDef(row.type);
  const fields = def.fields.filter((f) => (row.fields[f.key] ?? "").trim()).length;
  return fields + (row.summary.trim() ? 1 : 0);
}

export function isThin(row: HealthRow) {
  const def = typeDef(row.type);
  return def.fields.length > 0 && filledCount(row) < 2;
}

/** Entity ids @-mentioned anywhere in a prep document. */
export function mentionedIn(doc: unknown): Set<string> {
  const text = JSON.stringify(doc ?? "");
  const ids = new Set<string>();
  for (const m of text.matchAll(new RegExp(MENTION.source, "g"))) ids.add(m[2]);
  return ids;
}

/** Thin entries the party is likely to meet next session (T-02.11.01), first. */
export function thinUpcoming<T extends HealthRow>(rows: T[], upcoming: Set<string>): T[] {
  return rows.filter((r) => upcoming.has(r.id) && isThin(r));
}

/** Entries nothing links to and that link to nothing (T-02.11.02). */
export function orphans<T extends HealthRow>(rows: T[], links: Link[]): T[] {
  const touched = new Set<string>();
  for (const l of links) {
    touched.add(l.source_id);
    touched.add(l.target_id);
  }
  return rows.filter((r) => !SOLO.has(r.type) && !touched.has(r.id) && !r.fields.culture && !r.fields.deity);
}

/** Prompt cards per type (T-02.11.03). Questions that make an entry playable. */
export const PROMPTS: Record<string, string[]> = {
  npc: ["What does this NPC want that the party could give?", "What would make them lie to the party?", "Who do they owe, and who owes them?"],
  location: ["What's the first thing the party smells or hears here?", "Who here would sell out a neighbor, and for what?", "What changed here since the last time anyone looked?"],
  faction: ["What will they do next week if nobody stops them?", "Who inside the faction disagrees with the leader?", "What do they need that only the party can get?"],
  item: ["Who wants this item back?", "What's the catch when you use it?"],
  creature: ["Where is it most dangerous, and why does it go there?", "What does it want besides food?"],
  deity: ["What does this god want from mortals right now?", "Which priest is quietly losing faith?"],
  culture: ["What do outsiders always get wrong about these people?", "What would one of them never eat, say or touch?"],
  thread: ["What happens next session if the party ignores this?", "Which NPC is pushing this thread forward?"],
  secret: ["Where are three places the party could learn this?", "Who would kill to keep this quiet?"],
  plane: ["How does a mortal get there, and how do they get back?", "What's normal there that would be a miracle at home?"],
  shop: ["What's behind the counter that isn't for sale?", "Who else is shopping when the party walks in?"],
  church: ["Who climbed the ranks too fast?", "What does the church do for the poor, and what does it ask back?"],
  event: ["Who still remembers this, and how do they tell it?", "What's still lying where it happened?"],
};

export function promptsFor(type: string): string[] {
  return PROMPTS[type] ?? ["What makes this matter to one of the player characters?", "What would surprise the party about this?"];
}
