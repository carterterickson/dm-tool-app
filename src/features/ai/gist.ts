// One-line summaries of AI text (note on #344): show the first sentence, keep the whole text.
// Pure, so it is unit-tested.

/** The first sentence or line of `text`, cut to `max` characters at a word. Empty when the text is empty. */
export function gist(text: string, max = 110): string {
  const t = text.trim();
  if (!t) return "";
  const firstLine = t.split(/\r?\n/)[0].trim();
  // A sentence ends at . ! or ? followed by a space and a capital, unless it's an abbreviation like "St." or "Mr.".
  let s = firstLine;
  for (const m of firstLine.matchAll(/[.!?](?=\s+["“(]?[A-Z0-9@])/g)) {
    const head = firstLine.slice(0, m.index + 1);
    if (/\b(?:St|Mr|Mrs|Ms|Dr|Sr|Jr|Mt|vs)\.$/.test(head)) continue;
    s = head;
    break;
  }
  if (s.length > max) {
    const cut = s.slice(0, max - 1);
    const sp = cut.lastIndexOf(" ");
    s = `${(sp > max * 0.5 ? cut.slice(0, sp) : cut).replace(/[,;:—–-]\s*$/, "")}…`;
  }
  return s;
}

/** True when the whole text says more than its gist. */
export function hasMore(text: string, max = 110): boolean {
  const t = text.trim();
  return t.length > 0 && gist(t, max) !== t;
}
