// Unlinked mentions (T-01.04.04): places an entity's name or alias appears in other notes
// without an @-link, and the rewrite that links them all.

// Text that must not change: @-mentions, Markdown links, inline code, [[dice and embeds]].
const PROTECTED = /@\[[^\]\n]{1,200}\]\([^)\n]{1,80}\)|\[[^\]\n]*\]\([^)\n]*\)|`[^`\n]*`|\[\[[^\]\n]*\]\]/g;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Names worth matching: the name and aliases, 3+ characters, longest first so "Grey Lady" beats "Grey". */
export function matchNames(name: string, aliases: string[] = []): string[] {
  const all = [name, ...aliases].map((n) => n.trim()).filter((n) => n.length >= 3);
  return [...new Set(all)].sort((a, b) => b.length - a.length);
}

function pattern(names: string[]): RegExp | null {
  if (!names.length) return null;
  // Whole words only; letters, digits and apostrophes count as word characters.
  return new RegExp(`(?<![\\p{L}\\p{N}'])(?:${names.map(escape).join("|")})(?![\\p{L}\\p{N}])`, "giu");
}

/** Apply fn to the unprotected stretches of md. */
function eachFree(md: string, fn: (chunk: string) => string): string {
  let out = "";
  let last = 0;
  for (const m of md.matchAll(PROTECTED)) {
    out += fn(md.slice(last, m.index)) + m[0];
    last = m.index + m[0].length;
  }
  return out + fn(md.slice(last));
}

/** Every unlinked hit, with the line around it for context. */
export function findUnlinked(md: string, names: string[]): { text: string; context: string }[] {
  const re = pattern(names);
  if (!re) return [];
  const hits: { text: string; context: string }[] = [];
  for (const line of md.split("\n")) {
    eachFree(line, (chunk) => {
      for (const m of chunk.matchAll(re)) hits.push({ text: m[0], context: line.replace(/@\[([^\]]+)\]\([^)]+\)/g, "$1").trim().slice(0, 160) });
      return chunk;
    });
  }
  return hits;
}

/** Turn every unlinked hit into an @-mention of id, keeping the words as written. */
export function linkAll(md: string, names: string[], id: string): { md: string; count: number } {
  const re = pattern(names);
  if (!re) return { md, count: 0 };
  let count = 0;
  const out = eachFree(md, (chunk) =>
    chunk.replace(re, (text) => {
      count++;
      return `@[${text}](${id})`;
    }),
  );
  return { md: out, count };
}
