// World export (F-13.02): one Markdown file per entity with frontmatter, plus a full JSON dump.
// @-mentions become [[wikilinks]] so the folder opens cleanly in Obsidian; reading a file back restores them.

export type Row = Record<string, unknown> & { id: string; type: string; name: string };
export type Body = { md?: string; fields?: Record<string, unknown> } & Record<string, unknown>;

const MENTION = /@\[([^\]\n]{1,200})\]\(([0-9a-f-]{36})\)/g;
const WIKI = /\[\[([^\]|\n]{1,300})\|([^\]\n]{1,200})\]\]/g;
const DM_MARK = "<!-- dm-only: everything below this line is for the DM -->";

export function slugify(name: string): string {
  const s = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return s || "untitled";
}

/** A unique file path per entity: lore/<type>/<slug>.md, with -2, -3 for repeats. */
export function entityPaths(rows: Pick<Row, "id" | "type" | "name">[]): Map<string, string> {
  const used = new Set<string>();
  const out = new Map<string, string>();
  const sorted = [...rows].sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  for (const r of sorted) {
    const base = `lore/${slugify(r.type)}/${slugify(r.name)}`;
    let p = base;
    for (let n = 2; used.has(p); n++) p = `${base}-${n}`;
    used.add(p);
    out.set(r.id, `${p}.md`);
  }
  return out;
}

const stem = (path: string) => path.replace(/\.md$/, "");

export function mentionsToWiki(md: string, paths: Map<string, string>): string {
  return md.replace(MENTION, (whole, name: string, id: string) => {
    const p = paths.get(id);
    if (!p || name.includes("|")) return whole;
    return `[[${stem(p)}|${name}]]`;
  });
}

export function wikiToMentions(md: string, ids: Map<string, string>): string {
  return md.replace(WIKI, (whole, target: string, name: string) => {
    const id = ids.get(target.trim());
    return id ? `@[${name}](${id})` : whole;
  });
}

// Frontmatter keys first in this order; the rest follow alphabetically. "body" is the Markdown itself.
const ORDER = ["id", "type", "name", "summary", "status", "tags", "aliases", "fields"];

/** One entity as Markdown. Every column goes in the frontmatter as JSON (valid YAML), so nothing is lost. */
export function entityToMarkdown(row: Row, secret: Body | null | undefined, paths: Map<string, string>): string {
  const body = (row.body ?? {}) as Body;
  const keys = Object.keys(row).filter((k) => k !== "body");
  keys.sort((a, b) => {
    const ia = ORDER.indexOf(a);
    const ib = ORDER.indexOf(b);
    if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    return a.localeCompare(b);
  });
  const fm = keys.map((k) => `${k}: ${JSON.stringify(row[k] ?? null)}`);
  const bodyRest = Object.fromEntries(Object.entries(body).filter(([k]) => k !== "md"));
  if (Object.keys(bodyRest).length) fm.push(`body_extra: ${JSON.stringify(bodyRest)}`);
  if (typeof body.md !== "string") fm.push("body_no_md: true");
  if (secret) {
    const secretRest = Object.fromEntries(Object.entries(secret).filter(([k]) => k !== "md"));
    fm.push(`dm: ${JSON.stringify(secretRest)}`);
    if (typeof secret.md !== "string") fm.push("dm_no_md: true");
  }
  const parts = [`---\n${fm.join("\n")}\n---`, `# ${row.name}`];
  const md = typeof body.md === "string" ? body.md : "";
  parts.push(mentionsToWiki(md, paths));
  let out = parts.join("\n\n");
  if (secret) out += `\n\n${DM_MARK}\n\n${mentionsToWiki(typeof secret.md === "string" ? secret.md : "", paths)}`;
  return out + "\n";
}

/** Reads a file written by entityToMarkdown back into the row and its DM secret. */
export function markdownToEntity(textIn: string, ids: Map<string, string>): { row: Row; secret: Body | null } {
  const text = textIn.replace(/\r\n/g, "\n");
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) throw new Error("No frontmatter");
  const fm: Record<string, unknown> = {};
  for (const line of m[1].split("\n")) {
    const i = line.indexOf(": ");
    if (i < 0) continue;
    fm[line.slice(0, i)] = JSON.parse(line.slice(i + 2));
  }
  let rest = text.slice(m[0].length).replace(/^\n/, "");
  const heading = `# ${String(fm.name)}\n`;
  if (rest.startsWith(heading)) rest = rest.slice(heading.length).replace(/^\n/, "");
  let dmMd: string | null = null;
  const at = rest.indexOf(`\n\n${DM_MARK}\n\n`);
  if (at >= 0) {
    dmMd = rest.slice(at + DM_MARK.length + 4).replace(/\n$/, "");
    rest = rest.slice(0, at);
  } else rest = rest.replace(/\n$/, "");
  const { body_extra, body_no_md, dm, dm_no_md, ...cols } = fm as { body_extra?: Record<string, unknown>; body_no_md?: boolean; dm?: Record<string, unknown>; dm_no_md?: boolean };
  const row = { ...cols, body: { ...(body_extra ?? {}), ...(body_no_md ? {} : { md: wikiToMentions(rest, ids) }) } } as unknown as Row;
  const secret = dm !== undefined ? ({ ...dm, ...(dm_no_md ? {} : { md: wikiToMentions(dmMd ?? "", ids) }) } as Body) : null;
  return { row, secret };
}

export const README = (worldName: string, when: string, counts: Record<string, number>, errors: string[]) =>
  `# ${worldName}

Exported from DM Tool on ${when}.

- \`lore/\` has one Markdown file per entry, by type. Open the folder in Obsidian or any editor. Links between entries are [[wikilinks]].
  Everything about an entry is in its frontmatter, and DM-only notes come after the "dm-only" line.
- \`world.json\` has every table for this world, row for row: ${Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([t, n]) => `${t} ${n}`)
    .join(", ")}.
- \`assets/\` has your uploaded files, by their storage path.
${errors.length ? `\nNot included (couldn't read): ${errors.join("; ")}\n` : ""}`;
