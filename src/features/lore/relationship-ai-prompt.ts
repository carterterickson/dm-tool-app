// "Suggest how they know each other" (note #432). Pure, so it is unit-tested.

import { KINDS } from "./relations";

export type RelAiInput = {
  from: { name: string; type: string; summary: string };
  to: { name: string; type: string; summary: string };
  /** Set by the DM: the AI keeps it. Null: the AI picks one per option. */
  kind: string | null;
  attitude: number | null;
  /** What the DM already wrote on the form. */
  label: string;
  reverse: string;
  note: string;
  /** The campaign's date today and the calendar's month names, when the world has a calendar. */
  today: string;
  months: string[];
  related: string;
  previous: string[];
};

const KIND_LIST = KINDS.map((k) => `${k.key} (${k.label})`).join(", ");

export function relationshipPrompt(p: RelAiInput): { system: string; prompt: string } {
  const a = p.from.name || "the first";
  const b = p.to.name || "the second";
  const dated = !!p.today && p.months.length > 0;
  const system = `The DM is adding a relationship between two entries in their world and asked how the two know each other. Give three options that are genuinely different: a different bond, stake or secret each, not three wordings of one idea.

Each option fills the whole form:
- kind: one of ${KIND_LIST}.${p.kind ? ` The DM chose "${p.kind}": use it in every option.` : " Pick the one that fits."}
- attitude: how ${a} feels about ${b}, from -3 (hostile) through 0 (neutral) to +3 (devoted).${p.attitude !== null ? ` The DM chose ${p.attitude}: use it in every option.` : " Pick the one that fits."}
- from_side: what ${a} is to ${b}, as it would read on a label: "${a} → [from_side] → ${b}". Plain words a stranger to this world understands at once: a role, then the one fact that matters, under 10 words. Good: "wife; suspects him of hiding salvage money". Bad: "husband who thinks her glass is all she watches" (a riddle, not a fact).
- other_side: the same from ${b}'s side: "${b} → [other_side] → ${a}". Same rules.
- since: ${dated ? `when it began, as a date on the world's calendar (months: ${p.months.join(", ")}), written like "${p.today}" and before today, ${p.today}. A year alone is fine when the day wouldn't be known.` : `leave it empty: this world has no calendar.`}
- note: two short sentences. First: how they came to be tied, stated plainly. Second: the tension now, and what it could make happen at the table. Explain any name or term a reader might not know in a few words. No riddles, no hints at hidden meaning, no "perhaps".
- Agree with the campaign brief and the notes: never contradict a given, and build on what is already true of both. Use exact names.`;
  const known = [
    p.label && `From's side so far: ${p.label}`,
    p.reverse && `Other side so far: ${p.reverse}`,
    p.note && `Note so far: ${p.note}`,
  ].filter(Boolean);
  const who = (x: RelAiInput["from"]) => `${x.name} (${x.type.replace(/_/g, " ")})${x.summary ? `: ${x.summary}` : ""}`;
  const prompt = [
    p.related ? `<related_notes>\n${p.related}\n</related_notes>` : "",
    `<relationship>\nFrom: ${who(p.from)}\nTo: ${who(p.to)}${known.length ? `\nThe DM wrote:\n${known.map((k) => `- ${k}`).join("\n")}\nKeep these facts.` : ""}\n</relationship>`,
    p.previous.length ? `<already_offered>\nThe DM saw these and wants different ones:\n${p.previous.map((x) => `- ${x}`).join("\n")}\n</already_offered>` : "",
    "Return three options.",
  ]
    .filter(Boolean)
    .join("\n\n");
  return { system, prompt };
}
