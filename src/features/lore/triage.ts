// Inbox triage helpers (T-01.08.04). Pure, so they are unit-tested.

/** Appends an inbox idea to an entity's notes under a dated "From the inbox" line. */
export function appendIdea(existing: string, idea: string, date: string): string {
  const note = `**From the inbox (${date}):**\n${idea.trim()}`;
  return existing.trim() ? `${existing.trimEnd()}\n\n${note}` : note;
}

/** One prep-sheet line from an idea: prep items are single lines, so lines are joined. */
export function ideaToPrepLine(idea: string): string {
  return idea
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join(" · ")
    .slice(0, 2000);
}
