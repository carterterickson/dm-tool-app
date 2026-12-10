// Quick checks for the Up next column (Carter's note on #464): "roll Perception, you notice X".
// Found in what Prep already wrote, e.g. a DM-only note "Perception 12: one mooring line was cut
// clean". Pure, so it is unit-tested.

import { readScene } from "@/features/blocks/scene";
import type { RunBlock } from "./run-blocks";

export const SKILLS = [
  "Perception", "Investigation", "Insight", "Survival", "Arcana", "History", "Nature", "Religion", "Medicine",
  "Athletics", "Acrobatics", "Stealth", "Sleight of Hand", "Deception", "Persuasion", "Intimidation", "Animal Handling", "Performance",
] as const;

export type Check = {
  key: string;
  skill: string;
  dc: number;
  /** What they learn: the words to say when the check succeeds. */
  say: string;
  /** Where it is: the thing it's about and the numbered spot. */
  what?: string;
  spot?: { n: number; name: string };
};

const CHECK = new RegExp(`\\b(?:passive\\s+)?(${SKILLS.join("|")})\\s*(?:check\\s*)?\\(?\\s*(?:DC\\s*)?(\\d{1,2})\\s*\\)?(?:\\s*to\\s+(?:notice|spot|find|see|hear|smell)\\w*)?\\s*[:.,–—-]?\\s*`, "gi");

const tidy = (t: string) => {
  const s = t.trim().replace(/^[,.;:–—-]+\s*/, "");
  return s ? s[0].toUpperCase() + s.slice(1) : "";
};

/** Every check in one piece of text, each with the words that follow it up to the next check. */
export function checksIn(text: string): { skill: string; dc: number; say: string }[] {
  const hits = [...text.matchAll(CHECK)];
  return hits.flatMap((m, k) => {
    const dc = Number(m[2]);
    if (dc < 5 || dc > 30) return [];
    const end = k + 1 < hits.length ? hits[k + 1].index : text.length;
    const skill = SKILLS.find((s) => s.toLowerCase() === m[1].toLowerCase()) ?? m[1];
    return [{ skill, dc, say: tidy(text.slice(m.index + m[0].length, end)) }];
  });
}

/** The block's checks: from each spot's NPC and object notes first, then the block's own fields. */
export function blockChecks(b: Pick<RunBlock, "id" | "fields">): Check[] {
  const out: Check[] = [];
  readScene(b.fields.scene).sections.forEach((sec, si) => {
    const spot = { n: si + 1, name: sec.name };
    for (const t of sec.things) {
      checksIn(t.dm ?? "").forEach((c, k) => out.push({ ...c, key: `${b.id}:${si}:${t.name}:${k}`, what: t.name, spot }));
    }
  });
  for (const f of ["look_closer", "leads", "secret", "situation", "arrival", "stall", "tension"]) {
    // Line by line, so a check's words end with its line (Leads are one per line; Codex on #527).
    (b.fields[f] ?? "")
      .split("\n")
      .flatMap((line) => checksIn(line))
      .forEach((c, k) => out.push({ ...c, key: `${b.id}:${f}:${k}` }));
  }
  return out.filter((c) => c.say).slice(0, 12);
}

/** Who notices without rolling: passive Perception at or above the DC. */
export function passiveNoticers(dc: number, pcs: { name: string; fields: Record<string, string> }[]): string[] {
  return pcs.filter((p) => Number(p.fields.passive) >= dc).map((p) => p.name.split(" ")[0]);
}

export type Lead = { key: string; channel: string; text: string };

const MENTION = /@\[([^\]]+)\]\([^)]*\)/g;
const plain = (t: string) => tidy(t.replace(MENTION, "$1").replace(/\*\*/g, ""));
const SENSES = ["Sight", "Sound", "Smell", "Touch", "Taste", "Event", "Clue", "Rumor", "Handout", "Object", "Feeling"];

/**
 * Leads (#464): one per line, "Channel: what happens". "@[Name](id): words" is an NPC who says it.
 * Lines that are checks ("Perception 12: …") are left to Quick checks.
 */
export function leadsIn(text: string, prefix = "lead"): Lead[] {
  return (text ?? "")
    .split("\n")
    .map((l) => l.replace(/^\s*[-*•]\s*/, "").trim())
    .filter((l) => l && !checksIn(l).length)
    .flatMap((line, i): Lead[] => {
      const npc = line.match(/^@\[([^\]]+)\]\([^)]*\)\s*[:–—-]\s*(.+)$/);
      if (npc) return [{ key: `${prefix}:${i}`, channel: `${npc[1]} says`, text: plain(npc[2]) }];
      const head = line.match(/^([A-Za-z][\w ]{1,24}?)\s*:\s*(.+)$/);
      if (head) {
        const known = SENSES.find((s) => s.toLowerCase() === head[1].trim().toLowerCase());
        const channel = known ?? (head[1].trim().toLowerCase() === "npc" ? "Someone says" : head[1].trim());
        return [{ key: `${prefix}:${i}`, channel, text: plain(head[2]) }];
      }
      return [{ key: `${prefix}:${i}`, channel: "Lead", text: plain(line) }];
    })
    .slice(0, 8);
}

/** Plain lines of a field, @ links shown as their names. */
export const plainLines = (text: string) =>
  (text ?? "")
    .split("\n")
    .map((l) => plain(l.replace(/^\s*[-*•]\s*/, "")))
    .filter(Boolean)
    .slice(0, 8);
