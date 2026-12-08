// Setup wizard AI (note on #232, prompt rewrite Dec 2026): what each step asks for. Pure, so it is unit-tested.

export type SetupKind = "pitch" | "name" | "truth" | "town" | "site" | "threat";

/** The shape of one option, per step. Every option is one line the wizard can parse. */
export const SETUP_ASK: Record<SetupKind, string> = {
  pitch:
    "a campaign pitch: one sentence under 30 words that says who the heroes are, where they are, what goes wrong, and what makes this campaign different from every other one. If a pitch is already written, offer three sharper variations of it instead.",
  name: "a campaign title, 2 to 5 words, that fits the pitch and tone, is easy to say at the table, and doesn't sound like an existing book, film or game.",
  truth:
    "one truth about this world that every player knows before session one: a single sentence, concrete, that changes how a character would act (a law, a danger, a belief, a missing thing). It must not repeat or contradict the truths already listed.",
  town:
    "a starting place with the three people the party meets there, written on one line as: Name — sight; sound or smell; problem the locals live with | Person name: who they are and what they want | Person name: who they are and what they want | Person name: who they are and what they want. The three details make the pitch's trouble visible on day one. The three people are different from each other (one helps, one hides something, one is in trouble), have names in the campaign's style, and each wants something that pulls the party toward the trouble.",
  site: "an adventure site near the starting place, written as: Name — what's there and the one hook that pulls the party in. It must not repeat a site already listed.",
  threat:
    "a threat, written as: Name | what they want | what happens if nobody acts (one escalating step per session, ending in disaster). It should come out of the pitch and truths and want something the heroes care about.",
};

export type SetupDraftBrief = { pitch: string; truths: string; town: string; townAspects?: string; sites?: string[]; threats: string[] };

/** What the wizard knows so far, as a short brief for the prompt. */
export function setupBrief(d: SetupDraftBrief): string {
  const parts: string[] = [];
  if (d.pitch.trim()) parts.push(`Pitch: ${d.pitch.trim()}`);
  if (d.truths.trim()) parts.push(`Truths:\n${d.truths.trim()}`);
  if (d.town.trim()) parts.push(`Starting place: ${d.town.trim()}${d.townAspects?.trim() ? ` (${d.townAspects.trim().replace(/\n+/g, "; ")})` : ""}`);
  const sites = (d.sites ?? []).map((s) => s.trim()).filter(Boolean);
  if (sites.length) parts.push(`Adventure sites: ${sites.join("; ")}`);
  const threats = d.threats.map((t) => t.trim()).filter(Boolean);
  if (threats.length) parts.push(`Threats: ${threats.join("; ")}`);
  return parts.length ? parts.join("\n") : "Nothing yet: the DM is starting from a blank page.";
}

/** "Name — rest" or "Name | a | b" split into parts, for filling the wizard's fields from a picked option. */
export function splitOption(o: string): string[] {
  const s = o.trim();
  if (s.includes("|")) return s.split("|").map((x) => x.trim());
  const m = s.match(/^(.{1,80}?)\s+[—–-]\s+(.+)$/);
  return m ? [m[1].trim(), m[2].trim()] : [s];
}

export type TownPick = { name: string; aspects: string[]; npcs: { name: string; note: string }[] };

/** A starting-place option split into its name, three details and three people (note on #344). */
export function parseTown(o: string): TownPick {
  const [head = "", ...people] = o.split("|").map((x) => x.trim());
  const [name, rest = ""] = splitOption(head);
  const aspects = rest
    .split(/;\s*/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 3);
  const npcs = people
    .filter(Boolean)
    .slice(0, 3)
    .map((p) => {
      const m = p.match(/^(.{1,60}?)\s*(?::|—|–| - |,)\s*(.+)$/);
      return m ? { name: m[1].trim(), note: m[2].trim() } : { name: p, note: "" };
    });
  return { name, aspects, npcs };
}
