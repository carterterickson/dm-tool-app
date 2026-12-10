// Recap drafting (F-06.03). Rule-based, no AI. Pure, so it is unit-tested.
import { plainText } from "@/lib/markdown";
import type { DebriefEvent } from "./debrief";
import { ownTitle } from "@/features/sessions/title";

type Ref = { id: string; name: string };
const mention = (r: Ref) => `@[${r.name}](${r.id})`;

function list(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

function sentence(text: string) {
  const t = text.trim().replace(/\s+/g, " ");
  if (!t) return "";
  const s = t[0].toUpperCase() + t.slice(1);
  return /[.!?…]$/.test(s) ? s : `${s}.`;
}

/**
 * Three-part recap: where we were, what happened, where we are now.
 * Aims for about five sentences, per the guide on the recap page.
 */
export function draftRecap(input: {
  startLocation: Ref | null;
  endLocation: Ref | null;
  endDate: string;
  events: DebriefEvent[];
  met: Ref[];
  fought: Ref[];
  revealed: Ref[];
  hotThreads: Ref[];
  worldChanges: string;
}): string {
  const where = input.startLocation ? `The party began in ${mention(input.startLocation)}.` : "";

  const happened: string[] = [];
  if (input.met.length) happened.push(`They met ${list(input.met.slice(0, 4).map(mention))}.`);
  const moments = input.events.filter((e) => e.kind === "moment").slice(0, 2);
  for (const m of moments) happened.push(sentence(m.text));
  if (input.fought.length) happened.push(`They fought ${list(input.fought.slice(0, 3).map(mention))}.`);
  if (input.revealed.length) happened.push(`They learned that ${list(input.revealed.slice(0, 2).map((r) => r.name.replace(/[.]$/, "")))}.`);
  if (happened.length === 0) {
    const notes = input.events.filter((e) => e.kind === "note").slice(0, 2);
    for (const n of notes) happened.push(sentence(n.text));
  }

  const now: string[] = [];
  if (input.endLocation) now.push(`They are now in ${mention(input.endLocation)}${input.endDate ? ` on ${input.endDate}` : ""}.`);
  if (input.hotThreads.length) now.push(`Still open: ${list(input.hotThreads.slice(0, 2).map((t) => t.name.replace(/[?.]$/, "")))}?`);
  const changes = input.worldChanges.trim() ? sentence(input.worldChanges.split("\n")[0]) : "";

  return [
    "**Where we were.** " + (where || "_Add one line about where the party started._"),
    "**What happened.** " + (happened.join(" ") || "_Add the two or three things that mattered most._"),
    "**Where we are now.** " + ([...now, changes].filter(Boolean).join(" ") || "_Add where the session ended and the open question._"),
  ].join("\n\n");
}

const PLACEHOLDER = /_Add [^_]*_/g;
const PART = /\*\*(Where we were|What happened|Where we are now)\.\*\*\s*/g;

/** Plain text for the group chat (mentions become names, empty prompts dropped). */
export function recapAsText(md: string, title: string) {
  const body = md
    .replace(PLACEHOLDER, "")
    .split("\n")
    .map((l) => plainText(l))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return `${title}\n\n${body}`;
}

/** "Previously on…" read-aloud version for the start of next session (T-06.03.03). */
export function previouslyOn(md: string, campaignName: string) {
  const body = plainText(md.replace(PLACEHOLDER, "").replace(PART, ""))
    .replace(/\s+/g, " ")
    .trim();
  return body ? `Previously, on ${campaignName}… ${body}` : "";
}

/** Rough sentence count for the 5-sentence guide. */
export function sentenceCount(md: string) {
  return plainText(md.replace(PLACEHOLDER, "").replace(PART, ""))
    .split(/[.!?]+(?:\s|$)/)
    .filter((s) => s.trim().length > 2).length;
}

/** The notice players get when a recap is shared (T-10.03.03). */
export function recapNotice(number: number, title: string) {
  const t = ownTitle(number, title);
  return `The recap for session ${number}${t ? `, "${t}",` : ""} is up. Open Recaps to read it.`;
}
