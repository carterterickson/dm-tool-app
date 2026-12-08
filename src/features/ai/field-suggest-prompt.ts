// The job and request for "fill this field with AI" (field-suggest.ts). Pure, so it is unit-tested.

export type FieldAsk = { key: string; label: string; hint: string; secret: boolean; long: boolean };

export type FieldPromptInput = {
  kind: string;
  name: string;
  summary: string;
  known: Record<string, string>;
  ask: FieldAsk[];
  count: 1 | 3;
  previous: string[];
  related: string;
};

/** The job (system) and the request (prompt) for one call. */
export function fieldPrompt(p: FieldPromptInput): { system: string; prompt: string } {
  const one = p.ask.length === 1 && p.count === 3;
  const system = `The DM is filling in a form in their campaign notes and asked you to write ${one ? "one field" : "the empty fields"} for them.
- Everything must agree with what the DM already wrote on this form and with the campaign brief. Never contradict a given; build on it.
- Tie each answer to the campaign: use an existing name, place, faction, thread or player character by its exact name wherever it fits naturally. Where a player character's goal or struggle fits, aim the answer at it.
- Follow each field's label and hint exactly. A short field gets a phrase or one sentence. A long field opens with one summary sentence under 15 words (the app shows it as the one-line version), then one to three short sentences of detail the DM can read at a glance mid-game.
- Fields marked [secret] are for the DM only: put the real truth there, the thing the players will uncover.
- Write in the campaign's tone and naming style. Concrete nouns and verbs, no filler, no "perhaps".
${
  one
    ? "- Give three options that are genuinely different: a different angle, stake or twist each, not three wordings of one idea."
    : "- Give one answer per field. Make the answers fit each other, so the whole entry hangs together."
}
- No preamble, no labels, no quotation marks around the answer: just the text that goes in the box.`;

  const known = Object.entries(p.known).filter(([, v]) => v.trim());
  const prompt = [
    p.related ? `<related_notes>\n${p.related}\n</related_notes>` : "",
    `<form kind="${esc(p.kind)}">\n${p.name.trim() ? `Name: ${p.name.trim()}` : "Name: (not named yet)"}${p.summary.trim() ? `\nOne line: ${p.summary.trim()}` : ""}${
      known.length ? `\nAlready written:\n${known.map(([k, v]) => `- ${k}: ${v.trim()}`).join("\n")}` : "\nNothing else written yet."
    }\n</form>`,
    `<fields_to_fill>\n${p.ask.map((a) => `${a.key}: ${a.label}${a.hint ? ` (${a.hint})` : ""}${a.secret ? " [secret]" : ""}${a.long ? " [long]" : " [short]"}`).join("\n")}\n</fields_to_fill>`,
    p.previous.length ? `<already_offered>\nThe DM saw these and wants different ones:\n${p.previous.map((x) => `- ${x}`).join("\n")}\n</already_offered>` : "",
    one ? `Return three options for ${p.ask[0].key}.` : `Return one answer for each field key listed.`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return { system, prompt };
}

function esc(s: string) {
  return s.replace(/"/g, "'");
}
