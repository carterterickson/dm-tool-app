// The guided add flow's steps for one type (name, quick picks, one line, review). Pure.

import { typeDef, type FieldDef } from "@/features/lore/registry";

export type Pick =
  | { kind: "status"; key: "status"; label: string; options: string[] }
  | { kind: "choice"; key: string; label: string; options: string[]; multi: boolean; dm: boolean; custom?: boolean; /** Values the DM added before, listed first. */ mine?: string[] }
  | { kind: "link"; key: string; label: string; linkTypes?: string[]; dm: boolean }
  | { kind: "check"; key: string; label: string; dm: boolean };

/** Text fields that read well as a row of taps. The DM can still type anything later. */
export const SUGGEST: Record<string, Record<string, string[]>> = {
  npc: { role: ["Merchant", "Guard", "Noble", "Priest", "Smuggler", "Scholar", "Innkeeper", "Thief", "Farmer", "Adventurer"] },
  deity: { domains: ["Life", "Death", "War", "Nature", "Knowledge", "Light", "Trickery", "Tempest", "Forge", "Order"] },
  faction: { method: ["Trade", "Violence", "Blackmail", "Faith", "Politics", "Secrets", "Magic"] },
};

const MAX_PICKS = 4;

/**
 * Up to four tap-only questions: suggested roles first (the DM's own values on top), then the type's choices and links, then status.
 * `known` holds values the DM typed before, keyed "npc.role", so a custom role comes back next time.
 */
export function picksFor(type: string, known: Record<string, string[]> = {}): Pick[] {
  const def = typeDef(type);
  const picks: Pick[] = [];
  const suggest = SUGGEST[type] ?? {};
  for (const [key, options] of Object.entries(suggest)) {
    const f = def.fields.find((x) => x.key === key);
    const seen = new Set(options.map((o) => o.toLowerCase()));
    const mine = (known[`${type}.${key}`] ?? []).filter((o) => !seen.has(o.toLowerCase()));
    if (f) picks.push({ kind: "choice", key, label: f.label, options: [...mine, ...options], multi: false, dm: Boolean(f.dm), custom: true, mine });
  }
  const usable = (f: FieldDef) => !suggest[f.key] && !f.key.endsWith("_log") && ["select", "multi", "link", "check"].includes(f.kind) && (f.kind !== "select" && f.kind !== "multi" ? true : (f.options?.length ?? 0) > 0);
  const ordered = [...def.fields.filter((f) => !f.dm && usable(f)), ...def.fields.filter((f) => f.dm && usable(f))];
  for (const f of ordered) {
    if (f.kind === "link") picks.push({ kind: "link", key: f.key, label: f.label, linkTypes: f.linkTypes, dm: Boolean(f.dm) });
    else if (f.kind === "check") picks.push({ kind: "check", key: f.key, label: f.label, dm: Boolean(f.dm) });
    else picks.push({ kind: "choice", key: f.key, label: f.label, options: f.options ?? [], multi: f.kind === "multi", dm: Boolean(f.dm) });
  }
  const out = picks.slice(0, def.statuses.length ? MAX_PICKS - 1 : MAX_PICKS);
  if (def.statuses.length) out.push({ kind: "status", key: "status", label: "Status", options: def.statuses });
  return out;
}

/** Which section of a session's prep a new entry lands in. */
export function prepSectionFor(type: string): string {
  if (type === "npc") return "npcs";
  if (["location", "site", "shop", "room", "plane"].includes(type)) return "locations";
  if (["secret", "clue", "rumor", "foreshadow"].includes(type)) return "secrets";
  if (["item", "loot", "treasure_table"].includes(type)) return "rewards";
  if (["creature", "encounter", "trap"].includes(type)) return "monsters";
  if (type === "pc") return "characters";
  return "scenes";
}

/** An @-mention, in the app's markdown link form. Brackets in names are dropped. */
export function mention(name: string, id: string) {
  return `@[${name.replace(/[[\]]/g, "")}](${id})`;
}

/** The "Connected to" line written into a new entry's notes, so the links show both ways. */
export function connectedLine(links: { id: string; name: string }[]) {
  return links.length ? `Connected to ${links.map((l) => mention(l.name, l.id)).join(", ")}.` : "";
}

/** Comma list from a URL param, keeping only ids. */
export function idList(v: string | undefined, max = 12): string[] {
  return (v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[0-9a-f-]{36}$/i.test(s))
    .slice(0, max);
}

/** Fields "Draft the rest with AI" writes: free text, not logs, lists of relations or links. */
export function draftableFields(type: string): FieldDef[] {
  const own = type === "pc" ? PLAYER_OWNED : [];
  return typeDef(type).fields.filter(
    (f) => (f.kind === "text" || f.kind === "long") && !f.key.endsWith("_log") && !["relations", "rivals", "allies", "assets", "hooks", "log"].includes(f.key) && !own.includes(f.key),
  );
}

/**
 * A player character's fields that belong to its player (usage test pick, Dec 10): AI never
 * drafts the real player's name, their goals, flaw, ties, bonds or what they enjoy, and never
 * invents saving throws, which come from the character sheet.
 */
export const PLAYER_OWNED = ["player", "goal_short", "goal_mid", "goals", "fears", "ties", "bonds", "enjoys", "saves"];
