/**
 * Mentions are stored as `@[Name](id)`, but the editor shows only `Name`.
 * A Draft is what the textarea shows (`text`) plus where each linked name sits.
 * `toStored` puts the hidden ids back for saving.
 */
export type MentionRange = { start: number; end: number; id: string };
export type Draft = { text: string; marks: MentionRange[] };

const MENTION = /@\[([^\]\n]{1,200})\]\(((?:lib:)?[0-9a-z-]{1,60})\)/g;

export function fromStored(stored: string): Draft {
  let text = "";
  const marks: MentionRange[] = [];
  let last = 0;
  for (const m of stored.matchAll(MENTION)) {
    const at = m.index ?? 0;
    text += stored.slice(last, at);
    const start = text.length;
    text += m[1];
    marks.push({ start, end: text.length, id: m[2] });
    last = at + m[0].length;
  }
  text += stored.slice(last);
  return { text, marks };
}

export function toStored({ text, marks }: Draft): string {
  let out = "";
  let last = 0;
  for (const r of [...marks].sort((a, b) => a.start - b.start)) {
    const name = text.slice(r.start, r.end);
    if (!name || /[\]\n]/.test(name)) continue;
    out += text.slice(last, r.start) + `@[${name}](${r.id})`;
    last = r.end;
  }
  return out + text.slice(last);
}

/**
 * Applies a plain edit (old shown text → new shown text) to the marks.
 * Typing inside a linked name unlinks it. Deleting any part of a linked name
 * deletes the whole name, like removing a chip. `caret` is where the caret goes
 * when that happens.
 */
export function applyEdit(prev: Draft, next: string, caretHint?: number): Draft & { caret?: number } {
  const old = prev.text;
  let p = 0;
  const max = Math.min(old.length, next.length);
  // When the caret is known, the change ends there: keeps prefix/suffix honest for repeated letters.
  const prefixCap = caretHint !== undefined ? Math.min(max, caretHint) : max;
  while (p < prefixCap && old[p] === next[p]) p++;
  let s = 0;
  while (s < max - p && old[old.length - 1 - s] === next[next.length - 1 - s]) s++;
  const oldEnd = old.length - s;
  const inserted = next.slice(p, next.length - s);
  const delta = next.length - old.length;

  const marks: MentionRange[] = [];
  let chop: [number, number] | null = null;
  for (const r of prev.marks) {
    if (r.end <= p) {
      marks.push(r);
      continue;
    }
    if (r.start >= oldEnd) {
      marks.push({ ...r, start: r.start + delta, end: r.end + delta });
      continue;
    }
    // The edit touches this name. Deleting part of it removes the rest too;
    // typing inside it unlinks it and keeps the letters as plain text.
    if (inserted === "" && oldEnd > p && !chop) chop = [Math.min(r.start, p), p + Math.max(0, r.end - oldEnd)];
  }
  if (!chop) return { text: next, marks };
  const [from, to] = chop;
  const cut = to - from;
  const text = next.slice(0, from) + next.slice(to);
  return {
    text,
    caret: from,
    marks: marks.map((r) => (r.start >= to ? { ...r, start: r.start - cut, end: r.end - cut } : r)),
  };
}

/** Replaces shown text [from, to) with a linked name and a trailing space. */
export function insertMention(d: Draft, from: number, to: number, name: string, id: string): Draft & { caret: number } {
  const clean = name.replace(/[[\]\n]/g, "");
  const add = clean + " ";
  const delta = add.length - (to - from);
  const text = d.text.slice(0, from) + add + d.text.slice(to);
  const marks = d.marks
    .filter((r) => r.end <= from || r.start >= to)
    .map((r) => (r.start >= to ? { ...r, start: r.start + delta, end: r.end + delta } : r));
  marks.push({ start: from, end: from + clean.length, id });
  marks.sort((a, b) => a.start - b.start);
  return { text, marks, caret: from + add.length };
}

/** Replaces shown text [from, to) with plain text. */
export function insertPlain(d: Draft, from: number, to: number, plain: string): Draft & { caret: number } {
  const delta = plain.length - (to - from);
  const text = d.text.slice(0, from) + plain + d.text.slice(to);
  const marks = d.marks
    .filter((r) => r.end <= from || r.start >= to)
    .map((r) => (r.start >= to ? { ...r, start: r.start + delta, end: r.end + delta } : r));
  return { text, marks, caret: from + plain.length };
}
