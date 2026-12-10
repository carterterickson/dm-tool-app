// Small, safe Markdown renderer (ADR 0005). Builds React elements, never raw HTML,
// so user text can't inject markup. Supports what lore and prep notes need:
// headings, paragraphs, lists, checklists, quotes (read-aloud boxes), bold, italic,
// inline code, @-mentions `@[Name](id)`, Library mentions `@[Fireball](lib:id)` (T-12.10),
// inline dice `[[2d6+3]]`, and embeds on a line of their own: `[[stat:Goblin Warrior]]`
// (T-01.03.06), `[[spell:Fireball]]`, `[[item:Bag of Holding]]`.

import Link from "next/link";
import { keepStep } from "./step-link";
import type { ReactNode } from "react";

export const MENTION = /@\[([^\]\n]{1,200})\]\(([0-9a-f-]{36})\)/g;

/** A mention of a Library entry (creature, spell or item), not a lore page. */
export const LIB_MENTION = /@\[([^\]\n]{1,200})\]\(lib:([0-9a-f-]{36})\)/g;

/** Ids of every Library entry a text mentions. */
export function extractLibMentions(md: string): string[] {
  return [...new Set([...md.matchAll(LIB_MENTION)].map((m) => m[2]))];
}

export type Mention = { id: string; name: string; context: string };

/** Every mention in a text, with ~80 characters of the surrounding line as context. */
export function extractMentions(md: string): Mention[] {
  const out: Mention[] = [];
  for (const line of md.split("\n")) {
    for (const m of line.matchAll(MENTION)) {
      const plain = line.replace(MENTION, "$1").trim();
      out.push({ id: m[2], name: m[1], context: plain.slice(0, 160) });
    }
  }
  return out;
}

/** Plain text (mentions become names), for summaries and search. */
export function plainText(md: string): string {
  return md
    .replace(MENTION, "$1")
    .replace(LIB_MENTION, "$1")
    .replace(/\[\[(?:stat|spell|item):\s*([^\]]+)\]\]/gi, "$1")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/[*_`#>]/g, "")
    .replace(/^\s*[-*]\s+\[[ x]\]\s*/gim, "")
    .trim();
}

export type Resolver = (
  id: string,
) => { name: string; href: string; missing?: boolean; typeLabel?: string; summary?: string } | undefined;

/**
 * A linked mention. With a type or summary it also shows a small preview card on hover or
 * keyboard focus (T-01.03.02). CSS only, so it works in server and client components.
 */
export function MentionLink({
  href,
  name,
  typeLabel,
  summary,
}: {
  href: string;
  name: string;
  typeLabel?: string;
  summary?: string;
}) {
  if (!typeLabel && !summary) {
    return (
      <Link href={href} className="mention">
        {name}
      </Link>
    );
  }
  return (
    <span className="mention-wrap">
      <Link href={href} className="mention">
        {name}
      </Link>
      <span role="tooltip" className="mention-card">
        <span className="mention-card-type">{typeLabel}</span>
        <span className="mention-card-name">{name}</span>
        {summary && <span className="mention-card-summary">{summary}</span>}
      </span>
    </span>
  );
}

export type EmbedKind = "stat" | "spell" | "item";

type Opts = {
  resolve?: Resolver;
  /**
   * Resolves `@[Name](lib:id)`. Without it (the player view) the mention shows as its
   * plain name; with it, an entry it can't find shows as missing.
   */
  resolveLib?: Resolver;
  /** Renders a `[[spell:Name]]`, `[[item:Name]]` or `[[stat:Name]]` embed. */
  embed?: (kind: EmbedKind, name: string, key: string) => ReactNode;
  dice?: (formula: string, key: string) => ReactNode;
  /** Renders a `[[stat:Name]]` embed. Without it, embeds show as a labelled chip. */
  statBlock?: (name: string, key: string) => ReactNode;
  /** Renders `[text](url)` as a link (review cards). Without it the text stays as written. */
  links?: boolean;
  /** Runs when an in-app link is followed. */
  onLink?: () => void;
};

export const EMBED = /^\s*\[\[(stat|spell|item):\s*([^\]\n]{1,100}?)\s*\]\]\s*$/i;

/** Every embed in a text, in order, without repeats. */
export function extractEmbeds(md: string): { kind: EmbedKind; name: string }[] {
  const out: { kind: EmbedKind; name: string }[] = [];
  for (const line of md.split("\n")) {
    const m = line.match(EMBED);
    if (!m) continue;
    const kind = m[1].toLowerCase() as EmbedKind;
    if (!out.some((e) => e.kind === kind && e.name.toLowerCase() === m[2].toLowerCase()))
      out.push({ kind, name: m[2] });
  }
  return out;
}

/** Names of every stat-block embed in a text, in order, without repeats. */
export function extractStatEmbeds(md: string): string[] {
  return extractEmbeds(md)
    .filter((e) => e.kind === "stat")
    .map((e) => e.name);
}

const EMBED_ICON: Record<EmbedKind, string> = { stat: "⚔", spell: "✦", item: "◆" };

function StatChip({ name, kind = "stat" }: { name: string; kind?: EmbedKind }) {
  return (
    <span className="inline-flex items-center gap-1 rounded border border-border bg-surface-2 px-1.5 text-sm">
      {EMBED_ICON[kind]} {name}
    </span>
  );
}

type Block =
  | { t: "h"; level: number; text: string }
  | { t: "p"; text: string }
  | { t: "quote"; text: string }
  | { t: "ul"; items: { text: string; check?: boolean }[] }
  | { t: "ol"; items: string[] }
  | { t: "hr" }
  | { t: "embed"; kind: EmbedKind; name: string };

export function parseBlocks(md: string): Block[] {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ t: "p", text: para.join("\n") });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      flush();
      continue;
    }
    const embed = line.match(EMBED);
    if (embed) {
      flush();
      blocks.push({ t: "embed", kind: embed[1].toLowerCase() as EmbedKind, name: embed[2] });
      continue;
    }
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      flush();
      blocks.push({ t: "h", level: h[1].length, text: h[2] });
      continue;
    }
    if (/^\s*(---|\*\*\*)\s*$/.test(line)) {
      flush();
      blocks.push({ t: "hr" });
      continue;
    }
    if (/^>\s?/.test(line)) {
      flush();
      const q: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ""));
      i--;
      blocks.push({ t: "quote", text: q.join("\n") });
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      flush();
      const items: { text: string; check?: boolean }[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const raw = lines[i++].replace(/^\s*[-*]\s+/, "");
        const c = raw.match(/^\[( |x|X)\]\s*(.*)$/);
        items.push(c ? { text: c[2], check: c[1] !== " " } : { text: raw });
      }
      i--;
      blocks.push({ t: "ul", items });
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      flush();
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ""));
      i--;
      blocks.push({ t: "ol", items });
      continue;
    }
    para.push(line);
  }
  flush();
  return blocks;
}

const INLINE = /(@\[([^\]\n]{1,200})\]\(([0-9a-f-]{36})\))|(\[\[([^\]\n]{1,60})\]\])|(\*\*([^*\n]+)\*\*)|(`([^`\n]+)`)|(\*([^*\n]+)\*|_([^_\n]+)_)|(@\[([^\]\n]{1,200})\]\(lib:([0-9a-f-]{36})\))|(\[([^\]\n]{1,200})\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\))/g;

export function renderInline(text: string, opts: Opts, keyBase = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    const key = `${keyBase}-${n++}`;
    if (m[1]) {
      const target = opts.resolve?.(m[3]);
      if (target && !target.missing) {
        out.push(
          <MentionLink key={key} href={target.href} name={target.name} typeLabel={target.typeLabel} summary={target.summary} />,
        );
      } else {
        out.push(
          <span key={key} className="mention mention-missing" title="Deleted or not visible">
            {m[2]}
          </span>,
        );
      }
    } else if (m[4] && /^(stat|spell|item):/i.test(m[5])) {
      const [kind, ...rest] = m[5].split(":");
      out.push(<StatChip key={key} kind={kind.toLowerCase() as EmbedKind} name={rest.join(":").trim()} />);
    } else if (m[4]) {
      out.push(opts.dice ? opts.dice(m[5], key) : <code key={key}>{m[5]}</code>);
    } else if (m[6]) {
      out.push(<strong key={key}>{renderInline(m[7], opts, key)}</strong>);
    } else if (m[8]) {
      out.push(<code key={key}>{m[9]}</code>);
    } else if (m[10]) {
      out.push(<em key={key}>{m[11] ?? m[12]}</em>);
    } else if (m[13]) {
      const target = opts.resolveLib?.(m[15]);
      if (target) out.push(<MentionLink key={key} {...target} />);
      else if (opts.resolveLib)
        out.push(
          <span key={key} className="mention mention-missing" title="Not in Books and rules">
            {m[14]}
          </span>,
        );
      else out.push(m[14]);
    } else if (m[16]) {
      const href = m[18];
      if (!opts.links) out.push(m[16]);
      else if (href.startsWith("/"))
        // Client-side, so the Review panel's draft survives. A client-side redirect drops the #step=…
        // part, so /sample links carry it as ?step=… (see lib/step-link.ts).
        out.push(
          <Link key={key} href={keepStep(href)} onClick={opts.onLink} className="text-accent underline underline-offset-2">
            {renderInline(m[17], opts, key)}
          </Link>,
        );
      else
        out.push(
          <a key={key} href={href} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">
            {renderInline(m[17], opts, key)}
          </a>,
        );
    }
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function withBreaks(text: string, opts: Opts, key: string) {
  const lines = text.split("\n");
  return lines.flatMap((l, i) => (i ? [<br key={`${key}-br${i}`} />, ...renderInline(l, opts, `${key}-${i}`)] : renderInline(l, opts, `${key}-${i}`)));
}

export function Markdown({ text, resolve, resolveLib, dice, statBlock, embed, links, onLink, className = "" }: { text: string; className?: string } & Opts) {
  const opts = { resolve, resolveLib, dice, statBlock, embed, links, onLink };
  const blocks = parseBlocks(text);
  return (
    <div className={`prose-lite ${className}`}>
      {blocks.map((b, i) => {
        const k = `b${i}`;
        switch (b.t) {
          case "h": {
            const Tag = (["h3", "h4", "h5"] as const)[b.level - 1];
            return <Tag key={k}>{renderInline(b.text, opts, k)}</Tag>;
          }
          case "p":
            return <p key={k}>{withBreaks(b.text, opts, k)}</p>;
          case "quote":
            return (
              <blockquote key={k} className="read-aloud">
                {withBreaks(b.text, opts, k)}
              </blockquote>
            );
          case "ul":
            return (
              <ul key={k}>
                {b.items.map((it, j) => (
                  <li key={j} className={it.check === undefined ? "" : "check"}>
                    {it.check !== undefined && <input type="checkbox" checked={it.check} readOnly aria-label={it.check ? "done" : "not done"} />}
                    <span>{renderInline(it.text, opts, `${k}-${j}`)}</span>
                  </li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={k}>
                {b.items.map((it, j) => (
                  <li key={j}>{renderInline(it, opts, `${k}-${j}`)}</li>
                ))}
              </ol>
            );
          case "hr":
            return <hr key={k} />;
          case "embed":
            return (
              <div key={k} className="not-prose my-2">
                {(b.kind === "stat" ? (statBlock?.(b.name, k) ?? embed?.(b.kind, b.name, k)) : embed?.(b.kind, b.name, k)) ?? (
                  <StatChip kind={b.kind} name={b.name} />
                )}
              </div>
            );
        }
      })}
    </div>
  );
}
