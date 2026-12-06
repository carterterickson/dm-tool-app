// OneNote import: turn OneNote's own exports into Markdown notes for the notes importer.
// Pure (no pdf.js, no network), so it is unit-tested. The browser reads the files.
//
// What OneNote exports (checked Dec 2026):
// - OneNote for Mac: File → Save as PDF, one page per PDF.
// - OneNote on the web (Mac browser): File → Export as PDF, one page per PDF.
// - Any OneNote: select a page's text, copy, paste into the importer (HTML on the clipboard).
// - OneNote for Windows: File → Export → Section → Single File Web Page (.mht).

import type { LayerItem } from "@/features/library/layer-text";

// ---------- PDF (text layer) ----------

type Line = { text: string; x: number; y: number; h: number; page: number };

const BULLET = /^[•◦▪▫●○■□·‣⁃–-]\s*|^o\s+(?=\S)/;
const WEEKDAY_DATE =
  /^(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day,?\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}$/i;
const NUMERIC_DATE = /^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/;
const TIME = /^\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?$/i;

/** OneNote prints the page's created date and time under its title. */
export function isDateOrTime(s: string) {
  const t = s.trim();
  if (TIME.test(t) || WEEKDAY_DATE.test(t) || NUMERIC_DATE.test(t)) return true;
  // "Tuesday, December 2, 2025 3:45 PM" on one line.
  const m = t.match(/^(.*?)\s+(\d{1,2}:\d{2}\s*(?:[ap]\.?m\.?)?)$/i);
  return !!m && (WEEKDAY_DATE.test(m[1]) || NUMERIC_DATE.test(m[1]));
}

function toLines(pages: LayerItem[][]): Line[] {
  const out: Line[] = [];
  pages.forEach((items, page) => {
    const sorted = items.filter((i) => i.str.trim()).sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
    const rows: LayerItem[][] = [];
    for (const it of sorted) {
      const row = rows[rows.length - 1];
      const cy = it.y + it.h / 2;
      if (row && Math.abs(row[0].y + row[0].h / 2 - cy) < Math.min(row[0].h, it.h) / 2) row.push(it);
      else rows.push([it]);
    }
    for (const row of rows) {
      row.sort((a, b) => a.x - b.x);
      let text = "";
      let end = -1;
      for (const it of row) {
        const gap = end < 0 ? 0 : it.x - end;
        if (text && !/\s$/.test(text) && !/^\s/.test(it.str) && gap > 0.002) text += " ";
        text += it.str;
        end = it.x + it.w;
      }
      out.push({ text: text.replace(/\s+/g, " ").trim(), x: row[0].x, y: Math.min(...row.map((r) => r.y)), h: Math.max(...row.map((r) => r.h)), page });
    }
  });
  return out.filter((l) => l.text);
}

function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/**
 * One OneNote page saved as PDF → title + Markdown. Text size finds the title and headings,
 * bullet glyphs become list items, wrapped lines are joined back into paragraphs, and the
 * date and time OneNote prints under the title are dropped.
 */
export function pdfPageToMarkdown(pages: LayerItem[][], fileName: string): { title: string; md: string } {
  const lines = toLines(pages);
  const fallback = fileName.replace(/\.pdf$/i, "").trim() || "Untitled page";
  if (!lines.length) return { title: fallback, md: "" };
  const body = median(lines.filter((l) => l.text.length > 25).map((l) => l.h)) || median(lines.map((l) => l.h));

  let start = 0;
  let title = "";
  // Title: the first line on page 1 when it is clearly bigger than body text.
  if (lines[0].page === 0 && lines[0].h >= body * 1.3) {
    title = lines[0].text;
    start = 1;
    // A long title can wrap onto a second big line.
    if (lines[1] && lines[1].page === 0 && lines[1].h >= body * 1.3 && lines[1].y - lines[0].y < lines[0].h * 1.8) {
      title += ` ${lines[1].text}`;
      start = 2;
    }
  }
  while (lines[start] && start < 4 && isDateOrTime(lines[start].text)) start++;
  // The file name OneNote suggests is the page title; prefer it when the text gave none.
  if (!title) title = fallback;

  const rest = lines.slice(start);
  // List depth: bullets that start further right are nested. Group bullet indents that
  // are within a few points of each other.
  const isBullet = (t: string) => BULLET.test(t) && t.replace(BULLET, "").trim().length > 0;
  const indents: number[] = [];
  for (const x of rest.filter((l) => isBullet(l.text)).map((l) => l.x).sort((a, b) => a - b)) {
    if (!indents.length || x - indents[indents.length - 1] > 0.01) indents.push(x);
  }
  const depthOf = (x: number) => Math.max(0, indents.findIndex((i) => Math.abs(i - x) <= 0.01));
  const md: string[] = [];
  let para: Line | null = null;
  let prev: Line | null = null;
  const flushBlank = () => {
    if (md.length && md[md.length - 1] !== "") md.push("");
  };
  for (const l of rest) {
    const big = l.h >= body * 1.2 && l.text.length <= 90;
    const bullet = isBullet(l.text);
    const numbered = /^\d{1,2}[.)]\s+\S/.test(l.text);
    const gap = prev ? (prev.page === l.page ? l.y - (prev.y + prev.h) : body) : 0;
    if (big) {
      flushBlank();
      md.push(`${l.h >= body * 1.6 ? "#" : "##"} ${l.text}`, "");
      para = null;
    } else if (bullet || numbered) {
      const depth = bullet ? depthOf(l.x) : 0;
      const text = bullet ? `- ${l.text.replace(BULLET, "").trim()}` : l.text;
      if (para && !(prev && /^(\s*)(-|\d)/.test(md[md.length - 1] ?? ""))) flushBlank();
      md.push(`${"  ".repeat(Math.min(depth, 4))}${text}`);
      para = l;
    } else if (para && prev && gap < body * 0.9 && Math.abs(l.x - para.x) < 0.03 && l.page === prev.page) {
      // Wrapped line of the same paragraph or list item.
      md[md.length - 1] += ` ${l.text}`;
    } else {
      flushBlank();
      md.push(l.text);
      para = l;
    }
    prev = l;
  }
  return { title: title.slice(0, 200), md: md.join("\n").replace(/\n{3,}/g, "\n\n").trim() };
}

// ---------- HTML (clipboard paste and .mht) ----------

const BLOCKS = new Set(["P", "DIV", "LI", "UL", "OL", "H1", "H2", "H3", "H4", "H5", "H6", "TABLE", "TR", "BLOCKQUOTE", "SECTION", "ARTICLE", "BODY", "HTML"]);
const SKIP = new Set(["SCRIPT", "STYLE", "HEAD", "TITLE", "META", "LINK", "XML"]);

function fontPt(el: Element): number {
  const style = el.getAttribute("style") ?? "";
  const m = style.match(/font-size:\s*([\d.]+)\s*(pt|px)/i);
  if (!m) return 0;
  return m[2].toLowerCase() === "px" ? Number(m[1]) * 0.75 : Number(m[1]);
}

/**
 * HTML OneNote puts on the clipboard (or in a .mht) → Markdown. Headings come from
 * h1–h6 or from a big font-size on a short paragraph (how OneNote styles them).
 * Images become `![[image]]` so the notes importer counts and drops them.
 */
export function htmlToMarkdown(html: string, doc: Document = new DOMParser().parseFromString(html, "text/html")): string {
  const out: string[] = [];
  let buf = "";
  let listDepth = 0;
  const flush = (prefix = "") => {
    const t = buf.replace(/[ \t ]+/g, " ").replace(/ *\n */g, "\n").trim();
    buf = "";
    if (!t) return;
    out.push(prefix + t);
  };
  const inline = (node: Node): string => {
    if (node.nodeType === 3) return (node.textContent ?? "").replace(/\s+/g, " ");
    if (node.nodeType !== 1) return "";
    const el = node as Element;
    if (SKIP.has(el.tagName)) return "";
    if (el.tagName === "BR") return "\n";
    if (el.tagName === "IMG") return " ![[image]] ";
    const inner = [...el.childNodes].map(inline).join("");
    const style = el.getAttribute("style") ?? "";
    if (!inner.trim()) return inner;
    if (el.tagName === "B" || el.tagName === "STRONG" || /font-weight:\s*(bold|[6-9]00)/i.test(style)) return wrap(inner, "**");
    if (el.tagName === "I" || el.tagName === "EM" || /font-style:\s*italic/i.test(style)) return wrap(inner, "*");
    return inner;
  };
  const walk = (node: Node) => {
    if (node.nodeType !== 1) {
      buf += inline(node);
      return;
    }
    const el = node as Element;
    if (SKIP.has(el.tagName)) return;
    if (!BLOCKS.has(el.tagName) && ![...el.querySelectorAll("*")].some((c) => BLOCKS.has(c.tagName))) {
      buf += inline(el);
      return;
    }
    if (!BLOCKS.has(el.tagName)) {
      for (const c of el.childNodes) walk(c);
      return;
    }
    flush();
    const tag = el.tagName;
    if (tag === "UL" || tag === "OL") {
      listDepth++;
      let n = 0;
      for (const c of el.children) {
        if (c.tagName === "LI") {
          n++;
          walkItem(c, tag === "OL" ? `${n}. ` : "- ");
        } else walk(c);
      }
      listDepth--;
      if (!listDepth) out.push("");
      return;
    }
    if (tag === "TR") {
      const cells = [...el.children].map((c) => [...c.childNodes].map(inline).join("").replace(/\s+/g, " ").trim());
      if (cells.some(Boolean)) out.push(`| ${cells.join(" | ")} |`);
      return;
    }
    if (/^H[1-6]$/.test(tag)) {
      buf = [...el.childNodes].map(inline).join("").replace(/\*\*/g, "");
      flush(`${tag === "H1" ? "#" : tag === "H2" ? "##" : "###"} `);
      out.push("");
      return;
    }
    // A short paragraph in a big font is a OneNote heading.
    const pt = fontPt(el) || Math.max(0, ...[...el.querySelectorAll("[style]")].map(fontPt));
    const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    if (tag === "P" && pt >= 14 && text.length <= 90 && text) {
      out.push(`${pt >= 18 ? "#" : "##"} ${text}`, "");
      return;
    }
    for (const c of el.childNodes) walk(c);
    flush();
    if (tag === "P" || tag === "DIV" || tag === "BLOCKQUOTE" || tag === "TABLE") out.push("");
  };
  const walkItem = (li: Element, marker: string) => {
    const indent = "  ".repeat(Math.max(0, listDepth - 1));
    for (const c of li.childNodes) {
      if (c.nodeType === 1 && ((c as Element).tagName === "UL" || (c as Element).tagName === "OL")) {
        flush(indent + marker);
        marker = "";
        walk(c);
      } else buf += c.nodeType === 1 && BLOCKS.has((c as Element).tagName) ? ` ${(c as Element).textContent ?? ""} ` : inline(c);
    }
    if (marker || buf.trim()) flush(indent + (marker || "- "));
  };
  walk(doc.body ?? doc.documentElement);
  flush();
  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^(- |\d+\. )\s*$/gm, "")
    .trim();
}

function wrap(s: string, mark: string) {
  const lead = s.match(/^\s*/)![0];
  const trail = s.match(/\s*$/)![0];
  return `${lead}${mark}${s.trim()}${mark}${trail}`;
}

/** Title + body of a pasted page: the first heading, else the first short line. */
export function splitTitle(md: string, fallback = "Pasted page"): { title: string; md: string } {
  const lines = md.split("\n");
  const i = lines.findIndex((l) => l.trim());
  if (i < 0) return { title: fallback, md: "" };
  const first = lines[i].replace(/^#+\s*/, "").replace(/\*\*/g, "").trim();
  if (/^#/.test(lines[i]) || first.length <= 80) {
    let rest = lines.slice(i + 1);
    // Drop OneNote's created date and time right under the title.
    while (rest.length && (!rest[0].trim() || isDateOrTime(rest[0]))) rest = rest.slice(1);
    return { title: first.slice(0, 200), md: rest.join("\n").trim() };
  }
  return { title: fallback, md: md.trim() };
}

/** A page title that is safe as a file path (the importer splits paths on "/" and "#"). */
export const safeTitle = (t: string) => t.replace(/[/\\#]/g, "-").replace(/\s+/g, " ").trim() || "Untitled page";

/** What a pasted OneNote page becomes: HTML from the clipboard, else plain text. */
export function pastedPage(html: string, text: string): { path: string; text: string; onenote: true } | null {
  const md = html.trim() ? htmlToMarkdown(html) : text.trim();
  if (!md.trim()) return null;
  const { title, md: body } = splitTitle(md);
  return { path: `${safeTitle(title)}.md`, text: body, onenote: true };
}

/** The HTML inside a .mht / .mhtml file (Windows OneNote's "Single File Web Page"). */
export function mhtToHtml(raw: string): string {
  const boundary = raw.match(/boundary="?([^"\r\n;]+)"?/i)?.[1];
  const parts = boundary ? raw.split(`--${boundary}`) : [raw];
  for (const part of parts) {
    const split = part.search(/\r?\n\r?\n/);
    if (split < 0) continue;
    const head = part.slice(0, split);
    if (!/content-type:\s*text\/html/i.test(head)) continue;
    const body = part.slice(split).replace(/^\r?\n\r?\n/, "");
    const enc = head.match(/content-transfer-encoding:\s*([\w-]+)/i)?.[1]?.toLowerCase();
    const charset = head.match(/charset="?([\w-]+)/i)?.[1] ?? "utf-8";
    let bytes: Uint8Array;
    if (enc === "base64") bytes = Uint8Array.from(atob(body.replace(/\s+/g, "")), (c) => c.charCodeAt(0));
    else if (enc === "quoted-printable") bytes = qpDecode(body);
    else return body;
    try {
      return new TextDecoder(charset).decode(bytes);
    } catch {
      return new TextDecoder().decode(bytes);
    }
  }
  return /<html|<body|<p[\s>]/i.test(raw) ? raw : "";
}

function qpDecode(s: string): Uint8Array {
  const soft = s.replace(/=\r?\n/g, "");
  const out: number[] = [];
  for (let i = 0; i < soft.length; i++) {
    const c = soft[i];
    if (c === "=" && /^[0-9A-F]{2}$/i.test(soft.slice(i + 1, i + 3))) {
      out.push(parseInt(soft.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      const code = soft.charCodeAt(i);
      if (code < 128) out.push(code);
      else out.push(...new TextEncoder().encode(c));
    }
  }
  return new Uint8Array(out);
}

// ---------- Sorting pages into entry types ----------

type Cue = [RegExp, number];
const CUES: Record<string, { title: RegExp; body: Cue[] }> = {
  npc: {
    title: /\b(npcs?|characters?|people|villains?|merchant|innkeeper|captain|lord|lady|king|queen|sir|elder|priest(ess)?|mayor|baron(ess)?|duke|duchess)\b/i,
    body: [
      [/\b(he|she) (is|was|has|wants|knows|works|runs|lives|owns|fears|hates|loves|serves)\b/gi, 1],
      [/\b(race|species|class|age|personality|appearance|voice|mannerisms?|motivation|wants|ideals?|bonds?|flaws?|occupation|alignment)\s*:/gi, 2],
      [/\b(innkeeper|merchant|blacksmith|bartender|barkeep|captain|guard|priest(ess)?|noble(man|woman)?|scholar|smuggler|thief|mercenary|wizard|sorcerer|knight|mayor|shopkeeper|apprentice)\b/gi, 1],
      [/\b(his|her) (name|father|mother|brother|sister|daughter|son|wife|husband|past|family)\b/gi, 1],
      [/\b\d{2,3} years old\b/gi, 2],
    ],
  },
  location: {
    title: /\b(places?|locations?|city|town|village|hamlet|keep|castle|fort(ress)?|tower|temple|ruins?|tavern|inn|dungeon|cave(rn)?s?|forest|woods|mountains?|isles?|island|harbou?r|port|district|quarter|road|pass|swamp|marsh|desert|valley|kingdom|realm|region|map)\b/i,
    body: [
      [/\b(city|town|village|hamlet|settlement|capital|district|quarter|harbou?r|port|tavern|inn|market|temple|ruins?|castle|keep|fortress|tower|dungeon|cave(rn)?|forest|swamp|marsh|mountains?|river|lake|coast|island|road|bridge|gate|walls?)\b/gi, 1],
      [/\b(population|located|lies|sits|built on|north of|south of|east of|west of|miles? (from|north|south|east|west)|days?'? (ride|travel|walk)|terrain|climate|landmarks?|notable locations?|points of interest)\b/gi, 2],
      [/\b(population|government|ruler|exports?|districts?)\s*:/gi, 2],
    ],
  },
  faction: {
    title: /\b(factions?|guilds?|orders?|cults?|clans?|houses?|church|brotherhood|sisterhood|society|company|syndicate|council|circle|alliance|league|organi[sz]ations?)\b/i,
    body: [
      [/\b(guild|order|cult|clan|syndicate|brotherhood|sisterhood|society|council|circle|alliance|league|organi[sz]ation|faction)\b/gi, 1],
      [/\b(members?|membership|ranks?|recruits?|headquarters|leaders?hip|led by|founded|sworn|allies|enemies|rivals?)\b/gi, 1],
      [/\b(goals?|leader|headquarters|members|symbol|allies|enemies)\s*:/gi, 2],
    ],
  },
  item: {
    title: /\b(items?|artifacts?|artefacts?|relics?|treasures?|loot|weapons?|armou?r|sword|blade|dagger|axe|bow|staff|wand|rod|ring|amulet|cloak|boots|gloves|helm|shield|potion|scroll|tome|orb|crown|gem|key)\b/i,
    body: [
      [/\brequires attunement\b|\battunement\b/gi, 3],
      [/\b(common|uncommon|rare|very rare|legendary|artifact)\b(?=[^.]{0,40}\b(item|weapon|armou?r|wondrous|ring|rarity)\b)/gi, 2],
      [/\b(wondrous item|magic item|\+[123] (weapon|armou?r|bonus)|charges?|d\d+ \w+ damage|wielder|bearer|attuned)\b/gi, 2],
      [/\b(rarity|attunement|properties|damage|charges)\s*:/gi, 2],
    ],
  },
  deity: {
    title: /\b(gods?|goddess(es)?|deit(y|ies)|pantheon|religions?|faiths?)\b/i,
    body: [
      [/\b(god|goddess|deity|pantheon|divine|worship(ped|pers)?|clerics?|paladins?|holy symbol|domains?|faithful|prayers?)\b/gi, 1],
      [/\b(domains?|holy symbol|alignment|worshippers)\s*:/gi, 2],
    ],
  },
  creature: {
    title: /\b(monsters?|creatures?|beasts?|bestiary|dragons?|undead|demons?|devils?|abominations?)\b/i,
    body: [
      [/\b(armor class|hit points|challenge|speed|str dex con)\b/gi, 2],
      [/\b(AC|HP|CR)\s*:?\s*\d/g, 2],
      [/\b(creature|monster|beast|lair|swarm|horde)\b/gi, 1],
    ],
  },
  pc: {
    title: /\b(player characters?|pcs?|party|backstor(y|ies))\b/i,
    body: [
      [/\b(player|played by)\s*:/gi, 3],
      [/\bbackstory\b/gi, 1],
      [/\blevel \d+ (barbarian|bard|cleric|druid|fighter|monk|paladin|ranger|rogue|sorcerer|warlock|wizard|artificer)\b/gi, 2],
    ],
  },
  lore: {
    title: /\b(history|lore|legends?|myths?|timeline|ages?|eras?|prophec(y|ies)|calendar|cosmology|world ?building|setting|overview|rules)\b/i,
    body: [
      [/\b(long ago|centuries ago|ancient|legend (says|has it)|according to|the age of|in the (first|second|third) age|prophecy|chronicles?|histor(y|ians?)|cataclysm|war of)\b/gi, 1],
    ],
  },
};

export const SESSION_TITLE = /\b(session|sesh|game night|recap|episode|ep\.?)\s*#?\s*\d+\b|\bsession (notes|log|recap|prep)\b/i;

export type Sorted = { type: string; confident: boolean; guesses: string[]; tags: string[] };

/**
 * Guess what a OneNote page is from its title, section and text. A page files itself only
 * when one type clearly wins; otherwise it goes to the inbox with the top guesses as
 * one-tap choices.
 */
export function classifyPage(title: string, md: string, section = ""): Sorted {
  if (SESSION_TITLE.test(title) || SESSION_TITLE.test(section)) return { type: "lore", confident: true, guesses: ["lore"], tags: ["session-notes"] };
  const text = md.slice(0, 20_000);
  const scores: Record<string, number> = {};
  for (const [type, cue] of Object.entries(CUES)) {
    let s = 0;
    if (cue.title.test(title)) s += 4;
    if (section && cue.title.test(section)) s += 5;
    for (const [re, w] of cue.body) s += Math.min(4, (text.match(re) ?? []).length) * w;
    scores[type] = s;
  }
  // A short title that looks like a person's name ("Ysolde Varn") nudges towards NPC.
  if (/^[A-Z][a-z'’-]+(?: (?:of|the|von|van|de) )?(?: ?[A-Z][a-z'’-]+){1,2}$/.test(title.trim()) && scores.npc > 0) scores.npc += 1;
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [top, second] = ranked;
  const confident = top[1] >= 4 && top[1] >= second[1] * 2;
  const guesses = ranked.filter(([, s]) => s > 0).slice(0, 3).map(([t]) => t);
  for (const t of ["npc", "location", "lore"]) if (guesses.length < 3 && !guesses.includes(t)) guesses.push(t);
  return { type: confident ? top[0] : "inbox", confident, guesses, tags: [] };
}

/** Does this page title name a list of entries ("NPCs", "Places in Duskport")? */
export function isCollectionTitle(title: string) {
  return /^(the )?(npcs?|people|characters|cast|places|locations|towns|cities|factions|guilds|organi[sz]ations|items|magic items|treasures?|loot|gods|deities|pantheon|monsters|creatures|bestiary)\b/i.test(title.trim());
}
