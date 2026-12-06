// Consequence ledger (F-03.06). Pure, so it is unit-tested.
import { MENTION } from "@/lib/markdown";
import type { StoryRow } from "@/features/sessions/prep";

export type ConsequenceView = StoryRow & { why: string };

/**
 * Split pending consequences into "due now" and "watch" (T-03.06.03).
 * Due: marked due, "next session" after the session that caused it, a session number
 * reached, or the party at the trigger place. Dates and conditions need a human eye,
 * so they go to "watch".
 */
export function consequencesFor(rows: StoryRow[], ctx: { sessionNumber: number; locationId: string | null }) {
  const due: ConsequenceView[] = [];
  const watch: ConsequenceView[] = [];
  for (const r of rows) {
    if (r.type !== "consequence" || ["resolved", "dropped"].includes(r.status)) continue;
    const f = r.fields;
    const caused = Number(f.cause_session) || 0;
    if (r.status === "due") {
      due.push({ ...r, why: "marked due" });
      continue;
    }
    switch (f.trigger) {
      case "next session":
        if (!caused || ctx.sessionNumber > caused) due.push({ ...r, why: caused ? `from session ${caused}` : "next session" });
        else watch.push({ ...r, why: "next session" });
        break;
      case "session number": {
        const at = Number(f.trigger_session);
        if (at && ctx.sessionNumber >= at) due.push({ ...r, why: `session ${at}` });
        else watch.push({ ...r, why: at ? `session ${at}` : "session not set" });
        break;
      }
      case "party reaches a place":
        if (f.trigger_place && f.trigger_place === ctx.locationId) due.push({ ...r, why: "party is here" });
        else watch.push({ ...r, why: "when the party arrives" });
        break;
      default:
        watch.push({ ...r, why: f.trigger_when || f.trigger || "no trigger set" });
    }
  }
  return { due, watch };
}

/** Parse a cockpit quick-add like "they burned the granary @[Duskport](id) #fire". */
export function parseQuickConsequence(text: string) {
  const tags = [...text.matchAll(/(^|\s)#([\w-]{1,30})/g)].map((m) => m[2].toLowerCase());
  const mentions = [...text.matchAll(MENTION)].map((m) => m[2]);
  const name = text
    .replace(MENTION, "$1")
    .replace(/(^|\s)#[\w-]{1,30}/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
  return { name: name ? name[0].toUpperCase() + name.slice(1) : "", tags: [...new Set(tags)].slice(0, 10), affects: mentions[0] ?? null };
}
