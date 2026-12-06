// Notes import (F-13.01): Obsidian vaults, Markdown folders and Google Docs saved as Markdown.
// Pure, so it is unit-tested. The browser reads the files; nothing is uploaded until import.

import { classifyPage, isCollectionTitle } from "./onenote";

/** `onenote`: a page from a OneNote export, sorted by its text instead of its folder. */
export type VaultFile = { path: string; text: string; onenote?: boolean };

export type Note = {
  /** Path inside the vault, unique per note (plus "#n" for split headings). */
  key: string;
  name: string;
  folder: string;
  type: string;
  tags: string[];
  aliases: string[];
  status: string;
  summary: string;
  md: string;
  /** Obsidian %%comments%% become DM-only notes. */
  dmMd: string;
  images: number;
  /** OneNote pages: link plain-text mentions of known names, not only [[wikilinks]]. */
  plain?: boolean;
  /** Inbox notes: the types it most likely is, offered as one-tap choices. */
  guesses?: string[];
};

export const TYPE_GUESSES: [RegExp, string][] = [
  [/\b(npcs?|people|persons?|characters?|cast|villains?|allies)\b/i, "npc"],
  [/\b(locations?|places?|cities|towns?|regions?|geography|maps?|dungeons?|settlements?)\b/i, "location"],
  [/\b(factions?|organi[sz]ations?|guilds?|groups?|orgs?|houses?|cults?)\b/i, "faction"],
  [/\b(items?|artifacts?|artefacts?|treasures?|loot|equipment|magic items?)\b/i, "item"],
  [/\b(gods?|deit(y|ies)|religions?|pantheon)\b/i, "deity"],
  [/\b(creatures?|monsters?|bestiary|beasts?)\b/i, "creature"],
];

/** Guess an entity type from a folder name, tag or frontmatter value. Falls back to "lore". */
export function guessType(hint: string): string {
  const exact = hint.trim().toLowerCase();
  if (["npc", "location", "faction", "item", "deity", "creature", "lore"].includes(exact)) return exact;
  for (const [re, type] of TYPE_GUESSES) if (re.test(hint)) return type;
  return "lore";
}

/** Tiny YAML-ish frontmatter: `key: value`, `key: [a, b]` and `key:` followed by `- item` lines. */
export function parseFrontmatter(text: string): { data: Record<string, string | string[]>; body: string } {
  const m = text.replace(/^﻿/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { data: {}, body: text.replace(/^﻿/, "") };
  const data: Record<string, string | string[]> = {};
  let listKey: string | null = null;
  for (const raw of m[1].split(/\r?\n/)) {
    const item = raw.match(/^\s*-\s+(.*)$/);
    if (item && listKey) {
      (data[listKey] as string[]).push(unquote(item[1]));
      continue;
    }
    const kv = raw.match(/^([A-Za-z0-9_ -]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1].trim().toLowerCase();
    const val = kv[2].trim();
    if (val === "") {
      data[key] = [];
      listKey = key;
    } else if (val.startsWith("[") && val.endsWith("]")) {
      data[key] = val.slice(1, -1).split(",").map(unquote).filter(Boolean);
      listKey = null;
    } else {
      data[key] = unquote(val);
      listKey = null;
    }
  }
  return { data, body: text.slice(m[0].length) };
}

function unquote(s: string) {
  return s.trim().replace(/^["']|["']$/g, "").trim();
}

const asList = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? v.split(",").map((s) => s.trim()) : []).filter(Boolean);
const cleanTag = (t: string) => t.replace(/^#/, "").trim().toLowerCase().replace(/\s+/g, "-").slice(0, 60);

/** First real paragraph, as plain text, for the summary. */
export function firstParagraph(md: string) {
  for (const block of md.split(/\n\s*\n/)) {
    const t = block.trim();
    if (!t || /^(#|>|\||```|---|!\[|- \[|\* \[)/.test(t)) continue;
    const plain = t
      .replace(/!\[\[[^\]]*\]\]/g, "")
      .replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (_, a, b) => b ?? a)
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[*_`]/g, "")
      .replace(/^\s*[-*]\s+/gm, "")
      .replace(/\s+/g, " ")
      .trim();
    if (plain) return plain.length > 300 ? `${plain.slice(0, 297).replace(/\s+\S*$/, "")}…` : plain;
  }
  return "";
}

function splitComments(md: string) {
  const dm: string[] = [];
  const open = md.replace(/%%([\s\S]*?)%%/g, (_, c: string) => {
    if (c.trim()) dm.push(c.trim());
    return "";
  });
  return { open: open.replace(/\n{3,}/g, "\n\n").trim(), dm: dm.join("\n\n") };
}

function baseName(path: string) {
  const file = path.split("/").pop() ?? path;
  return file.replace(/\.(md|markdown|txt)$/i, "").trim();
}

/** Folder used for type mapping: the first folder under the vault root, or "(top level)". */
export function topFolder(path: string) {
  const parts = path.split("/").filter(Boolean);
  // A picked folder includes its own name as the first part: skip it when there's more.
  const inner = parts.length > 2 ? parts.slice(1, -1) : [];
  return inner[0] ?? "(top level)";
}

function noteFrom(key: string, name: string, folder: string, body: string, fm: Record<string, string | string[]>): Note {
  const { open, dm } = splitComments(body);
  const inlineTags = [...open.matchAll(/(?:^|\s)#([A-Za-z][\w/-]{1,40})/g)].map((m) => m[1]);
  const tags = [...new Set([...asList(fm.tags), ...asList(fm.tag), ...inlineTags].map(cleanTag).filter(Boolean))].slice(0, 30);
  // Frontmatter type wins, then the folder, then a tag that names a type exactly (#npc).
  const exactTag = tags.find((t) => ["npc", "location", "faction", "item", "deity", "creature"].includes(t));
  const fmType = (typeof fm.type === "string" && fm.type) || (typeof fm.category === "string" && fm.category) || "";
  const typeHint = fmType || (guessType(folder) !== "lore" ? folder : exactTag ?? folder);
  const summary = (typeof fm.summary === "string" && fm.summary) || (typeof fm.description === "string" && fm.description) || firstParagraph(open);
  return {
    key,
    name: ((typeof fm.title === "string" && fm.title) || name).slice(0, 200),
    folder,
    type: guessType(typeHint),
    tags,
    aliases: asList(fm.aliases ?? fm.alias).map((a) => a.slice(0, 60)).slice(0, 20),
    status: typeof fm.status === "string" ? fm.status.slice(0, 40) : "",
    summary: summary.slice(0, 500),
    md: open,
    dmMd: dm,
    images: (open.match(/!\[\[[^\]]+\]\]|!\[[^\]]*\]\([^)]+\)/g) ?? []).length,
  };
}

/** Split a long document (Google Docs export) into one note per `#` or `##` heading. */
export function splitByHeadings(file: VaultFile, level: 1 | 2 = 2): VaultFile[] {
  const { body } = parseFrontmatter(file.text);
  const re = level === 1 ? /^#\s+(.+)$/ : /^#{1,2}\s+(.+)$/;
  const out: VaultFile[] = [];
  let cur: { title: string; lines: string[] } | null = null;
  for (const line of body.split(/\r?\n/)) {
    const h = line.match(re);
    if (h) {
      if (cur) out.push({ path: `${file.path}#${cur.title}`, text: cur.lines.join("\n") });
      cur = { title: h[1].replace(/[*_`]/g, "").trim(), lines: [] };
    } else if (cur) cur.lines.push(line);
  }
  if (cur) out.push({ path: `${file.path}#${cur.title}`, text: cur.lines.join("\n") });
  return out.length ? out : [file];
}

/** Read every Markdown file into notes. Non-Markdown files and Obsidian config are skipped. */
export function parseVault(files: VaultFile[], opts: { splitHeadings?: boolean } = {}) {
  const skipped: string[] = [];
  const notes: Note[] = [];
  for (const f of files) {
    if (/(^|\/)\.(obsidian|trash|git)\//.test(f.path) || !/\.(md|markdown|txt)$/i.test(f.path)) {
      skipped.push(f.path);
      continue;
    }
    const folder = topFolder(f.path);
    if (f.onenote) {
      notes.push(...oneNoteNotes(f, folder, !!opts.splitHeadings));
      continue;
    }
    if (opts.splitHeadings) {
      for (const part of splitByHeadings(f)) {
        const title = part.path.includes("#") ? part.path.split("#").pop()! : baseName(f.path);
        notes.push(noteFrom(part.path, title, folder, part.text, {}));
      }
      continue;
    }
    const { data, body } = parseFrontmatter(f.text);
    if (!body.trim() && !Object.keys(data).length) {
      skipped.push(f.path);
      continue;
    }
    notes.push(noteFrom(f.path, baseName(f.path), folder, body, data));
  }
  return { notes, skipped };
}

/**
 * A OneNote page → notes. A page titled like a list ("NPCs", "Places") is split into one
 * note per heading. Each note is sorted by its text; unclear ones go to the inbox.
 */
function oneNoteNotes(f: VaultFile, folder: string, split: boolean): Note[] {
  const title = baseName(f.path);
  const section = folder === "(top level)" ? "" : folder;
  const headings = (f.text.match(/^#{1,2}\s+\S/gm) ?? []).length;
  const parts = (split || isCollectionTitle(title)) && headings >= 2 ? splitByHeadings(f) : [f];
  return parts.map((part) => {
    const name = part === f ? title : part.path.split("#").pop()!;
    const note = noteFrom(part.path, name, folder, part.text, {});
    // A list page's title ("NPCs") is a strong hint for every entry on it.
    const hint = part === f ? section : [section, title].filter(Boolean).join(" ");
    const sorted = classifyPage(name, note.md, hint);
    return {
      ...note,
      type: sorted.type,
      tags: [...new Set([...note.tags, "onenote", ...sorted.tags, ...(sorted.confident ? [] : ["needs-sorting"])])],
      plain: true,
      guesses: sorted.confident ? undefined : sorted.guesses,
    };
  });
}

/** Names too common to auto-link from plain text. */
const STOP_NAMES = new Set(["notes", "session", "the party", "party", "town", "city", "inn", "tavern", "king", "queen", "lord", "lady", "history", "lore", "items", "npcs", "places"]);

export type Existing = { id: string; name: string; aliases: string[] };
export type Planned = Note & { id: string; duplicateOf: string | null };

/**
 * Give every note an id, mark duplicates of existing entities (same name or alias),
 * and turn `[[wikilinks]]` into `@[Name](id)` mentions. Unresolved links stay as plain text.
 */
export function planImport(notes: Note[], existing: Existing[], newId: () => string) {
  const byName = new Map<string, { id: string; name: string }>();
  const key = (s: string) => s.trim().toLowerCase();
  for (const e of existing) {
    byName.set(key(e.name), e);
    for (const a of e.aliases) if (!byName.has(key(a))) byName.set(key(a), e);
  }
  const planned: Planned[] = notes.map((n) => {
    const dup = byName.get(key(n.name));
    return { ...n, id: dup ? dup.id : newId(), duplicateOf: dup ? dup.id : null };
  });
  // Notes win over existing aliases; first note with a name wins over later ones.
  const local = new Map<string, { id: string; name: string }>();
  for (const p of planned) {
    if (!local.has(key(p.name))) local.set(key(p.name), { id: p.id, name: p.name });
    for (const a of p.aliases) if (!local.has(key(a))) local.set(key(a), { id: p.id, name: p.name });
  }
  const find = (target: string) => local.get(key(target)) ?? byName.get(key(target));

  const unresolved = new Map<string, number>();
  let linked = 0;
  const rewrite = (md: string) =>
    md
      .replace(/!\[\[[^\]]*\]\]/g, "")
      .replace(/\[\[([^\]|#^]+)(?:[#^][^\]|]*)?(?:\|([^\]]+))?\]\]/g, (_, target: string, label?: string) => {
        const t = target.split("/").pop()!.replace(/\.md$/i, "").trim();
        const hit = find(t);
        if (!hit) {
          unresolved.set(t, (unresolved.get(t) ?? 0) + 1);
          return label ?? t;
        }
        linked++;
        return `@[${(label ?? hit.name).replace(/[[\]]/g, "")}](${hit.id})`;
      });
  for (const p of planned) {
    p.md = rewrite(p.md);
    p.dmMd = rewrite(p.dmMd);
  }
  // OneNote pages have no wikilinks: link the first plain mention of each known name.
  const terms = new Map<string, { id: string; name: string }>();
  for (const p of planned) for (const n of [p.name, ...p.aliases]) if (!terms.has(n)) terms.set(n, local.get(key(n))!);
  for (const e of existing) for (const n of [e.name, ...e.aliases]) if (!terms.has(n)) terms.set(n, { id: e.id, name: e.name });
  const usable = [...terms].filter(([n]) => n.trim().length >= 4 && /[A-Z]/.test(n) && !STOP_NAMES.has(n.toLowerCase()));
  if (usable.length && planned.some((p) => p.plain)) {
    const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?<![\\w@[])(${usable.map(([n]) => esc(n)).sort((a, b) => b.length - a.length).join("|")})(?![\\w\\]])`, "g");
    const linkPlain = (md: string, selfId: string) => {
      const done = new Set<string>([selfId]);
      // Leave existing mentions, links, headings and code alone.
      return md
        .split(/(@\[[^\]]*\]\([^)]*\)|\[[^\]]*\]\([^)]*\)|^#.*$|`[^`]*`)/m)
        .map((chunk, i) => {
          if (i % 2 === 1) return chunk;
          return chunk.replace(re, (m: string) => {
            const hit = terms.get(m);
            if (!hit || done.has(hit.id)) return m;
            done.add(hit.id);
            linked++;
            return `@[${m}](${hit.id})`;
          });
        })
        .join("");
    };
    for (const p of planned) {
      if (!p.plain) continue;
      p.md = linkPlain(p.md, p.id);
      p.dmMd = linkPlain(p.dmMd, p.id);
    }
  }
  return {
    planned,
    linked,
    unresolved: [...unresolved].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })),
  };
}
