"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { QuillIcon } from "@/features/create/rollers";
import { button, buttonQuiet, card, input, label, select, textarea } from "@/components/ui/styles";
import { saveHomebrew, searchLibrary, type LibraryHit } from "@/features/library/actions";
import { parseItem } from "@/features/library/parse-item";
import { parseSpell } from "@/features/library/parse-spell";
import { parseStatBlock } from "@/features/library/parse-statblock";
import type { ItemCard, SpellCard } from "./entry";
import { KIND_LABEL, MAX_IMAGE_CHARS, safeImage } from "./entry";
import { ItemCardView, SpellCardView } from "./entry-cards";
import {
  blankItem,
  blankMonster,
  blankSpell,
  formToMonster,
  ANY_ARMOR,
  ANY_WEAPON,
  ARMORS,
  ITEM_TYPES,
  WEAPONS,
  itemProblems,
  itemToForm,
  joinItemType,
  monsterProblems,
  monsterToForm,
  parseHomebrewJson,
  SIZES,
  spellProblems,
  spellToForm,
  splitItemType,
  type HomebrewKind,
  type Imported,
  type MonsterForm,
} from "./homebrew";
import { entryToCopy } from "./homebrew-actions";
import { homebrewIdeas } from "./homebrew-ai";
import { randomFrom, randomName } from "./homebrew-random";
import type { PictureShape } from "@/features/ai/config";
import { makePicture, pictureAiReady, recentAiPictures } from "@/features/ai/picture-ai";
import { EarlierPictures, ShapePicker, type Earlier } from "@/features/ai/picture-ui";
import { searchPictures, type BookArt, type LibraryArt, type LibraryPicture } from "./picture-library";
import { mod, signed, type MonsterData } from "./monster";
import { StatBlock } from "./stat-block";
import { BalanceCheck } from "./balance-check";

/** Dev previews search these instead of the database. */
export type PreviewEntry = { id: string; kind: HomebrewKind; name: string; data: Record<string, unknown> };
export type Copied = { kind: HomebrewKind; name: string; data: Record<string, unknown>; from?: string };

const SCHOOLS = ["Abjuration", "Conjuration", "Divination", "Enchantment", "Evocation", "Illusion", "Necromancy", "Transmutation"];
const RARITIES = ["Common", "Uncommon", "Rare", "Very Rare", "Legendary", "Artifact"];
const NOUN: Record<HomebrewKind, string> = { creature: "monster", spell: "spell", magic_item: "item" };

/** One numbered step of an editor: a clear heading, a one-line hint, then its fields. */
function Step({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <header className="flex items-start gap-3">
        <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-text">
          {n}
        </span>
        <div className="flex min-w-0 flex-col">
          <h2 id={id} className="text-base font-semibold leading-7">
            <span className="sr-only">Step {n}: </span>
            {title}
          </h2>
          {hint && <p className="text-sm text-muted">{hint}</p>}
        </div>
      </header>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

/** A number you check at the table (AC, HP, CR): big and easy to spot. */
function BigNumber({ text, value, onChange, hint, sub }: { text: string; value: string; onChange: (v: string) => void; hint?: string; sub?: ReactNode }) {
  return (
    <label className="flex flex-col justify-between gap-1 rounded-md border border-border bg-surface-2 p-2 text-center">
      <span className="eyebrow">{text}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={hint} inputMode="text" className="min-h-12 w-full rounded-md border border-border bg-surface px-2 text-center text-2xl font-semibold tabular-nums text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" />
      {sub}
    </label>
  );
}

/** Load any browser-readable image (file, data URL or SVG) for drawing. */
function loadImage(src: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(src);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("unreadable"));
    img.src = url;
  });
}

/** Turn a picked image into a small WebP (or JPEG) data URL that fits on the entry. */
async function shrinkImage(file: Blob): Promise<string> {
  const img = await loadImage(file);
  const w = img.naturalWidth || 512;
  const h = img.naturalHeight || 512;
  for (const [edge, quality] of [[640, 0.82], [480, 0.75], [360, 0.7]] as const) {
    const scale = Math.min(1, edge / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    let url = canvas.toDataURL("image/webp", quality);
    if (!url.startsWith("data:image/webp")) url = canvas.toDataURL("image/jpeg", quality);
    if (url.length <= MAX_IMAGE_CHARS) return url;
  }
  throw new Error("too big");
}

/** Picture colors: a light glyph on deep verdigris, readable in light and dark mode. */
const ICON_BG = "#1f4d45";
const ICON_FG = "#eef6f2";

/** An icon as a standalone 512px SVG on its colored tile, ready to shrink into the entry. */
function iconSvg(p: LibraryPicture): Blob {
  const s = p.size;
  const pad = s * 0.12;
  const k = (s - pad * 2) / s;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 ${s} ${s}" style="color:${ICON_FG}"><rect width="${s}" height="${s}" fill="${ICON_BG}"/><g transform="translate(${pad} ${pad}) scale(${k})" fill="${ICON_FG}">${p.body}</g></svg>`;
  return new Blob([svg], { type: "image/svg+xml" });
}

/** A painted portrait on a soft verdigris backdrop, as a 512px PNG ready to shrink into the entry. */
async function artImage(p: LibraryArt): Promise<Blob> {
  const res = await fetch(p.src);
  if (!res.ok) throw new Error("missing");
  const img = await loadImage(await res.blob());
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const glow = ctx.createRadialGradient(256, 200, 40, 256, 256, 380);
  glow.addColorStop(0, ART_GLOW);
  glow.addColorStop(1, ICON_BG);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 512, 512);
  ctx.drawImage(img, 0, 0, 512, 512);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/png"));
}

const ART_GLOW = "#3d7f72";

/** A picture from the DM's own book, fetched from its signed URL. */
async function bookImage(p: BookArt): Promise<Blob> {
  const res = await fetch(p.src);
  if (!res.ok) throw new Error("missing");
  return res.blob();
}
const TILE = "grid aspect-square w-full place-items-center overflow-hidden rounded-md border border-border hover:ring-2 hover:ring-accent focus-visible:ring-2 focus-visible:ring-accent";

/** Built-in painted portraits, then fantasy icons, matching the search (the entry's name until you type), ready to pick. */
function PictureLibrary({ name, onPick }: { name: string; onPick: (dataUrl: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [found, setFound] = useState<{ q: string; list: LibraryPicture[]; art: LibraryArt[]; books: BookArt[] }>({ q: "", list: [], art: [], books: [] });
  const [msg, setMsg] = useState("");
  const term = (typed ?? name).trim();
  const limit = more ? 48 : 12;
  const artLimit = more ? 24 : 6;
  useEffect(() => {
    if (term.length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      const r = await searchPictures(term, limit, artLimit);
      if (live) setFound({ q: `${term}|${limit}`, list: r.pictures, art: r.art, books: r.books });
    }, 150);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [term, limit, artLimit]);
  const ready = found.q === `${term}|${limit}`;
  const list = term.length >= 2 ? found.list : [];
  const artList = term.length >= 2 ? found.art : [];
  const bookList = term.length >= 2 ? found.books : [];
  const use = async (make: () => Promise<Blob> | Blob) => {
    try {
      onPick(await shrinkImage(await make()));
      setMsg("");
    } catch {
      setMsg("Couldn't use that picture. Pick another.");
    }
  };
  const grid = `grid grid-cols-4 gap-2 sm:grid-cols-6 ${ready ? "" : "opacity-60"}`;
  return (
    <div className="flex flex-col gap-3">
      <label className={label}>
        Search pictures
        <input type="search" value={typed ?? name} onChange={(e) => setTyped(e.target.value)} placeholder="ogre, dragon, sword, potion…" className={input} />
      </label>
      {bookList.length > 0 && (
        <section aria-label="From your books" className="flex flex-col gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">From your books</h4>
          <ul aria-label="Pictures from your books" className={grid}>
            {bookList.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => use(() => bookImage(p))} aria-label={`Use picture: ${p.title}${p.book ? `, from ${p.book}` : ""}`} title={p.book ? `${p.title} · ${p.book}` : p.title} className={TILE}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a signed URL to the DM's private copy; next/image can't fetch it */}
                  <img src={p.src} alt="" loading="lazy" className="size-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {artList.length > 0 && (
        <section aria-label="Artwork" className="flex flex-col gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">Artwork</h4>
          <ul aria-label="Artwork to pick from" className={grid}>
            {artList.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => use(() => artImage(p))} aria-label={`Use picture: ${p.title}`} title={p.title} className={TILE} style={{ background: `radial-gradient(circle at 50% 40%, ${ART_GLOW}, ${ICON_BG} 75%)` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a small bundled WebP; next/image adds nothing here */}
                  <img src={p.src} alt="" loading="lazy" className="size-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {list.length > 0 && (
        <section aria-label="Icons" className="flex flex-col gap-2">
          {(artList.length > 0 || bookList.length > 0) && <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">Icons</h4>}
          <ul aria-label="Pictures to pick from" className={grid}>
            {list.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => use(() => iconSvg(p))} aria-label={`Use picture: ${p.title}`} title={p.title} className={`${TILE} p-2`} style={{ background: ICON_BG, color: ICON_FG }}>
                  <svg viewBox={`0 0 ${p.size} ${p.size}`} aria-hidden="true" className="size-full" dangerouslySetInnerHTML={{ __html: p.body }} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {term.length < 2 && <p className="text-sm text-muted">Type a word, like ogre or sword, to see pictures.</p>}
      {term.length >= 2 && ready && list.length === 0 && artList.length === 0 && bookList.length === 0 && <p className="text-sm text-muted">No pictures for &ldquo;{term}&rdquo;. Try a simpler word, like dragon, sword or potion.</p>}
      {ready && (list.length >= limit || artList.length >= artLimit) && !more && (
        <button type="button" onClick={() => setMore(true)} className={`${buttonQuiet} self-center`}>
          Show more pictures
        </button>
      )}
      {msg && <p role="alert" className="text-sm text-bad">{msg}</p>}
      <AiPicture subject={term} onPick={(url) => use(() => fetch(url).then((r) => r.blob()))} />
      <p className="text-xs text-muted">
        Artwork from{" "}
        <a href="https://www.wesnoth.org" target="_blank" rel="noreferrer" className="underline">
          Battle for Wesnoth
        </a>{" "}
        (GPL v2+ or CC BY-SA 4.0). Icons by Lorc, Delapouite and others from{" "}
        <a href="https://game-icons.net" target="_blank" rel="noreferrer" className="underline">
          game-icons.net
        </a>{" "}
        (CC BY 3.0).{" "}
        <Link href="/credits" className="underline">
          Credits
        </Link>
      </p>
    </div>
  );
}

/** "Make one with AI" under the library, when AI pictures are set up: a painted picture of what the DM describes. */
function AiPicture({ subject, onPick }: { subject: string; onPick: (dataUrl: string) => Promise<void> }) {
  const [state, setState] = useState<{ ready: boolean; left: number } | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shape, setShape] = useState<PictureShape>("portrait");
  const [msg, setMsg] = useState("");
  const [earlier, setEarlier] = useState<Earlier[]>([]);
  useEffect(() => {
    let live = true;
    pictureAiReady().then((r) => live && setState(r.ready ? { ready: true, left: r.left } : { ready: false, left: 0 }));
    recentAiPictures(undefined, 6).then((l) => live && setEarlier(l));
    return () => {
      live = false;
    };
  }, []);
  if (!state) return null;
  // Saved pictures stay pickable even when no new ones can be made (daily limit, AI off).
  if (!state.ready)
    return earlier.length ? (
      <section aria-label="Your AI pictures" className="flex flex-col gap-2 rounded-md border border-dashed border-border p-3">
        <EarlierPictures list={earlier} onPick={(p) => onPick(p.url).then(() => setMsg(`Using ${p.name}.`))} />
        {msg && <p role="status" className="text-sm">{msg}</p>}
      </section>
    ) : null;
  const words = (typed ?? subject).trim();
  const make = async () => {
    setBusy(true);
    setMsg("");
    const r = await makePicture(words, shape);
    if (r.ok) {
      await onPick(r.dataUrl);
      setState({ ready: true, left: r.left });
      if (r.assetId) setEarlier((l) => [{ id: r.assetId!, name: words, url: r.dataUrl, shape }, ...l].slice(0, 6));
      setMsg(r.savedTo ? `Made with AI, put on it, and saved to Assets in ${r.savedTo}. ${r.left} left today.` : `Made with AI and put on it. ${r.left} left today.`);
    } else setMsg(r.error);
    setBusy(false);
  };
  return (
    <section aria-label="Make a picture with AI" className="flex flex-col gap-2 rounded-md border border-dashed border-border p-3">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">Not finding it? Make one with AI</h4>
      <label className={label}>
        Describe the picture
        <input type="text" value={typed ?? subject} onChange={(e) => setTyped(e.target.value)} placeholder="an old dwarf blacksmith with a burned beard" maxLength={300} className={input} />
      </label>
      <ShapePicker value={shape} onChange={setShape} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={make} disabled={busy || words.length < 2} className={button}>
          {busy ? "Painting… about 10 seconds" : "Make a picture"}
        </button>
        <span className="text-xs text-muted">{state.left} left today · free</span>
      </div>
      {msg && <p role="status" className="text-sm">{msg}</p>}
      <EarlierPictures list={earlier} onPick={(p) => onPick(p.url).then(() => setMsg(`Using ${p.name}.`))} />
    </section>
  );
}

/** The Picture step: the current picture, upload or remove, and icons to pick from. */
function PicturePicker({ value, onChange, name }: { value: string; onChange: (v: string) => void; name: string }) {
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return setMsg("Pick an image file.");
    try {
      onChange(await shrinkImage(f));
      setMsg("");
    } catch {
      setMsg("Couldn't read that picture. Try a JPEG or PNG.");
    }
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- a small inline data URL
          <img src={value} alt={`Picture of ${name || "it"}`} className="size-24 shrink-0 rounded-md border border-border object-cover" />
        ) : (
          <span aria-hidden="true" className="grid size-24 shrink-0 place-items-center rounded-md border border-dashed border-border text-center text-xs text-muted">
            No picture yet
          </span>
        )}
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm">{value ? "This picture is on it." : "Pick one below, or upload your own."}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => file.current?.click()} className={buttonQuiet}>
              Upload your own
            </button>
            {value && (
              <button type="button" onClick={() => onChange("")} className={buttonQuiet}>
                Remove
              </button>
            )}
          </div>
          {msg && <p role="alert" className="text-xs text-bad">{msg}</p>}
        </div>
        <input ref={file} type="file" accept="image/*" aria-label="Picture file" className="sr-only" tabIndex={-1} onChange={(e) => pick(e.target.files?.[0]).finally(() => (e.target.value = ""))} />
      </div>
      <PictureLibrary name={name} onPick={onChange} />
    </div>
  );
}

/** Step 1 of every editor: search the Library as you type and copy a match, or start blank. */
function StartFrom({ kind, onCopy, onBlank, preview }: { kind: HomebrewKind; onCopy: (c: Copied) => void; onBlank: () => void; preview?: PreviewEntry[] }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ q: string; list: LibraryHit[] }>({ q: "", list: [] });
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const term = q.trim();
  useEffect(() => {
    if (term.length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      const found = preview
        ? preview.filter((p) => p.kind === kind && p.name.toLowerCase().includes(term.toLowerCase())).map((p) => ({ id: p.id, kind: p.kind, name: p.name, summary: "" }))
        : (await searchLibrary(term)).filter((h) => h.kind === kind);
      if (live) setHits({ q: term, list: found });
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [term, kind, preview]);
  const shown = term.length >= 2 && hits.q === term ? hits.list : [];
  const pick = (h: LibraryHit) =>
    start(async () => {
      const r: Copied | { error: string } = preview ? preview.find((p) => p.id === h.id)! : await entryToCopy(h.id);
      if ("error" in r) return setMsg(r.error);
      onCopy(r);
      setQ("");
      setMsg(`Copied ${r.name}. Make changes below, then save it.`);
    });
  const noun = NOUN[kind];
  return (
    <>
      <label className={label}>
        Copy one from the Library
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={kind === "creature" ? "Start typing, like Ogre" : kind === "spell" ? "Start typing, like Fireball" : "Start typing, like Flame Tongue"}
          aria-label={`Copy and modify a ${KIND_LABEL[kind].toLowerCase()}`}
          aria-controls={`${kind}-matches`}
          autoComplete="off"
          className={input}
        />
      </label>
      {shown.length > 0 && (
        <ul id={`${kind}-matches`} aria-label="Library matches" className="flex flex-col divide-y divide-border overflow-hidden rounded-md border border-border">
          {shown.map((h) => (
            <li key={h.id}>
              <button type="button" onClick={() => pick(h)} disabled={pending} className="flex min-h-11 w-full items-baseline gap-2 px-3 py-2 text-left text-sm hover:bg-surface-2">
                <span className="font-semibold">{h.name}</span>
                {h.summary && <span className="truncate text-muted">{h.summary}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {term.length >= 2 && hits.q === term && shown.length === 0 && <p className="text-sm text-muted">Nothing in the Library called &ldquo;{term}&rdquo;.</p>}
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <span>or</span>
        <button
          type="button"
          onClick={() => {
            onBlank();
            setMsg(`Blank ${noun} ready. Fill in the steps below.`);
          }}
          className={buttonQuiet}
        >
          Start a blank {noun}
        </button>
      </div>
      {msg && (
        <p role="status" className="text-sm font-medium text-text">
          {msg}
        </p>
      )}
    </>
  );
}

export type AiReady = { ready: boolean; why?: string };
const helpBtn = "inline-flex min-h-8 items-center gap-1 rounded-md border border-border bg-surface px-2 text-xs font-medium text-text hover:bg-surface-2 disabled:opacity-50";

/**
 * A field with idea buttons beside its label: Random (a quick generator) and AI ideas
 * (three options from the AI, using what's filled in so far). Pick an idea to use it.
 */
function Helped({ id, text, children, kind, field, draft, onUse, onRandom, ai, preview }: {
  id: string;
  text: string;
  children: ReactNode;
  kind: HomebrewKind;
  field?: "name" | "effect" | "traits" | "actions";
  draft: () => Record<string, unknown>;
  onUse: (v: string) => void;
  onRandom?: () => void;
  ai?: AiReady;
  preview?: boolean;
}) {
  const [ideas, setIdeas] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [pending, run] = useTransition();
  const ask = () =>
    run(async () => {
      setMsg("");
      const r = preview ? { ok: true as const, options: [`${text} idea one`, `${text} idea two`, `${text} idea three`] } : await homebrewIdeas({ kind, field: field!, draft: draft() });
      if (!r.ok) return setMsg(r.error);
      setIdeas(r.options);
    });
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {text}
        </label>
        <span className="flex gap-1">
          {onRandom && (
            <button type="button" onClick={onRandom} aria-label={`Random ${text.toLowerCase()}`} className={helpBtn}>
              <span aria-hidden="true">🎲</span> Random
            </button>
          )}
          {field && ai?.ready && (
            <button type="button" onClick={ask} disabled={pending} aria-label={`AI ideas for ${text.toLowerCase()}`} className={helpBtn}>
              <QuillIcon size={14} /> {pending ? "Thinking…" : "AI ideas"}
            </button>
          )}
        </span>
      </div>
      {children}
      {ideas.length > 0 && (
        <ul aria-label={`Ideas for ${text.toLowerCase()}`} className="flex flex-col gap-1 rounded-md border border-border bg-surface-2 p-2">
          {ideas.map((idea) => (
            <li key={idea} className="flex items-start gap-2 text-sm">
              <span className="min-w-0 flex-1 whitespace-pre-line">{idea}</span>
              <button type="button" onClick={() => (onUse(idea), setIdeas([]))} className={helpBtn}>
                Use
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => setIdeas([])} className="text-xs text-muted hover:underline">
              Close ideas
            </button>
          </li>
        </ul>
      )}
      {msg && <p role="alert" className="text-xs text-bad">{msg}</p>}
    </div>
  );
}

/** Add an AI or typed ability to a list of paragraphs. */
const addParagraph = (text: string, more: string) => (text.trim() ? `${text.trim()}\n\n${more}` : more);

/** "Which weapon?" / "Which armor?": the rules list, generic picks, or a new type. */
function BasePicker({ base, which, onChange }: { base: string; which: string; onChange: (which: string) => void }) {
  const list: readonly string[] = base === "Weapon" ? WEAPONS : ARMORS;
  const any: readonly string[] = base === "Weapon" ? ANY_WEAPON : ANY_ARMOR;
  const known = list.includes(which) || any.includes(which);
  const [custom, setCustom] = useState(!!which && !known);
  const value = custom ? "__new" : known ? which : "";
  const noun = base === "Weapon" ? "weapon" : "armor";
  return (
    <div className="flex flex-col gap-2">
      <Helped id={`which-${noun}`} text={`Which ${noun}?`} kind="magic_item" draft={() => ({})} onUse={onChange} onRandom={() => (setCustom(false), onChange(randomFrom(list)))}>
        <select
          id={`which-${noun}`}
          value={value}
          onChange={(e) => {
            const v = e.target.value;
            setCustom(v === "__new");
            onChange(v === "__new" ? "" : v);
          }}
          className={select}
        >
          <option value="">None</option>
          <optgroup label="Generic">
            {any.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </optgroup>
          <optgroup label={base === "Weapon" ? "Weapons with rules" : "Armor with rules"}>
            {list.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </optgroup>
          <option value="__new">New {noun} type…</option>
        </select>
      </Helped>
      {custom && (
        <label className={label}>
          Name the new {noun} type
          <input value={which} onChange={(e) => onChange(e.target.value)} placeholder={base === "Weapon" ? "Chain Sickle" : "Coral Plate"} className={input} autoFocus />
        </label>
      )}
    </div>
  );
}

/** Last step: save to the Homebrew list. Blocks the save while the form has problems. */
function SaveBar({ problems, onSave, name }: { problems: string[]; onSave: () => Promise<{ id: string } | { error: string }>; name: string }) {
  const [msg, setMsg] = useState<{ text: string; href?: string } | null>(null);
  const [pending, start] = useTransition();
  const save = () =>
    start(async () => {
      const r = await onSave();
      setMsg("error" in r ? { text: r.error } : { text: `Saved ${name} to Homebrew.`, href: r.id ? `/library/e/${r.id}` : undefined });
    });
  return (
    <>
      {problems.length > 0 && (
        <ul aria-label="Fix before saving" className="list-disc pl-5 text-sm text-bad">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <div>
        <button type="button" onClick={save} disabled={pending || problems.length > 0} className={button}>
          Save to Homebrew
        </button>
      </div>
      <p className="text-xs text-muted">Homebrew is your own list, kept apart from your books. Saving again with the same name updates it.</p>
      {msg && (
        <p role="status" className="text-sm text-muted">
          {msg.text}{" "}
          {msg.href && (
            <Link href={msg.href} className="text-accent hover:underline">
              Open it
            </Link>
          )}
        </p>
      )}
    </>
  );
}

function Field({ k, text, f, set, hint }: { k: keyof MonsterForm; text: string; f: MonsterForm; set: (k: keyof MonsterForm, v: string) => void; hint?: string }) {
  return (
    <label className={label}>
      {text}
      <input value={f[k]} onChange={(e) => set(k, e.target.value)} placeholder={hint} className={input} />
    </label>
  );
}

function Area({ k, text, f, set, hint, rows = 4 }: { k: keyof MonsterForm; text: string; f: MonsterForm; set: (k: keyof MonsterForm, v: string) => void; hint: string; rows?: number }) {
  return (
    <label className={label}>
      {text}
      <textarea value={f[k]} onChange={(e) => set(k, e.target.value)} placeholder={hint} rows={rows} className={textarea} />
    </label>
  );
}

/** Editor beside a live preview: steps on the left, the finished entry on the right. */
function Layout({ steps, preview }: { steps: ReactNode; preview: ReactNode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-3">{steps}</div>
      <div className="flex min-w-0 flex-col gap-2 lg:sticky lg:top-20 lg:self-start">
        <h2 className="eyebrow">Preview</h2>
        {preview}
      </div>
    </div>
  );
}

const run = (preview: boolean, real: () => Promise<{ id: string } | { error: string }>) => (preview ? Promise.resolve({ id: "" }) : real());
const withImage = <T extends object>(x: T, image: string): T & { image?: string } => (image ? { ...x, image } : x);

/** Monster editor with a live stat block (T-12.02.01, T-12.02.02). */
export function MonsterEditor({ preview, copied, entries, ai }: { preview?: boolean; copied?: MonsterData | null; entries?: PreviewEntry[]; ai?: AiReady }) {
  const [f, setF] = useState<MonsterForm>(() => (copied ? monsterToForm(copied) : { ...blankMonster(), name: "Saltmarsh Lurker" }));
  const [image, setImage] = useState(() => safeImage(copied?.image) ?? "");
  const set = (k: keyof MonsterForm, v: string) => setF((x) => ({ ...x, [k]: v }));
  const m = withImage(formToMonster(f), image);
  const problems = monsterProblems(f);
  const more = !!(f.bonusActions.trim() || f.reactions.trim() || f.legendary.trim());
  return (
    <Layout
      steps={
        <>
          <Step n={1} title="Start from" hint="Copy a monster to change, or start from nothing.">
            <StartFrom
              kind="creature"
              onCopy={(c) => {
                setF(monsterToForm(c.data as MonsterData));
                setImage(safeImage(c.data.image) ?? "");
              }}
              onBlank={() => {
                setF(blankMonster());
                setImage("");
              }}
              preview={preview ? entries : undefined}
            />
          </Step>
          <Step n={2} title="Name and look">
            <Helped id="monster-name" text="Name" kind="creature" field="name" draft={() => m} onUse={(v) => set("name", v)} onRandom={() => set("name", randomName("creature"))} ai={ai} preview={preview}>
              <input id="monster-name" value={f.name} onChange={(e) => set("name", e.target.value)} className={`${input} text-lg font-semibold sm:text-lg`} />
            </Helped>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <label className={label}>
                Size
                <select value={f.size} onChange={(e) => set("size", e.target.value)} className={select}>
                  {[...new Set([...SIZES, f.size])].filter(Boolean).map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <Field k="type" text="Type" f={f} set={set} hint="Fey (Goblinoid)" />
              <Field k="alignment" text="Alignment" f={f} set={set} hint="Chaotic evil" />
            </div>
          </Step>
          <Step n={3} title="Picture" hint="Optional. It shows on its Library page and stat block.">
            <PicturePicker value={image} onChange={setImage} name={f.name} />
          </Step>
          <Step n={4} title="Core numbers" hint="Armor Class, Hit Points and challenge rating: the numbers you check most at the table.">
            <div className="grid grid-cols-3 gap-2">
              <BigNumber text="Armor Class" value={f.ac} onChange={(v) => set("ac", v)} />
              <BigNumber text="Hit Points" value={f.hp} onChange={(v) => set("hp", v)} />
              <BigNumber text="Challenge rating" value={f.cr} onChange={(v) => set("cr", v)} hint="1/4" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field k="hitDice" text="Hit dice" f={f} set={set} hint="5d8+5" />
              <Field k="speed" text="Speed" f={f} set={set} hint="30 ft., fly 60 ft." />
            </div>
          </Step>
          <Step n={5} title="Ability scores" hint="The modifier under each updates as you type.">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {(["str", "dex", "con", "int", "wis", "cha"] as const).map((k) => {
                const n = Number(f[k]);
                return (
                  <label key={k} className="flex flex-col items-center gap-1 rounded-md border border-border bg-surface-2 p-2 text-center">
                    <span className="eyebrow">{k.toUpperCase()}</span>
                    <input value={f[k]} inputMode="numeric" onChange={(e) => set(k, e.target.value)} className="min-h-11 w-full rounded-md border border-border bg-surface text-center text-xl font-semibold tabular-nums text-text sm:min-h-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" />
                    <span className="text-xs text-muted tabular-nums">{f[k].trim() && Number.isFinite(n) ? signed(mod(n)) : "–"}</span>
                  </label>
                );
              })}
            </div>
          </Step>
          <Step n={6} title="Defenses, senses and languages" hint="Leave any of these empty if they don't apply.">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field k="saves" text="Saving throws" f={f} set={set} hint="Dex +4, Wis +2" />
              <Field k="skills" text="Skills" f={f} set={set} hint="Stealth +6, Perception +2" />
              <Field k="resistances" text="Resistances" f={f} set={set} hint="Cold, Fire" />
              <Field k="immunities" text="Immunities" f={f} set={set} hint="Poison" />
              <Field k="vulnerabilities" text="Vulnerabilities" f={f} set={set} />
              <Field k="conditionImmunities" text="Condition immunities" f={f} set={set} hint="Poisoned" />
              <Field k="senses" text="Senses" f={f} set={set} hint="Darkvision 60 ft." />
              <Field k="languages" text="Languages" f={f} set={set} hint="Common, Goblin" />
            </div>
          </Step>
          <Step n={7} title="What it can do" hint={'Write one ability per paragraph: "Name. What it does." Leave a blank line between them.'}>
            <Helped id="monster-traits" text="Traits (always on)" kind="creature" field="traits" draft={() => m} onUse={(v) => set("traits", addParagraph(f.traits, v))} ai={ai} preview={preview}>
              <textarea id="monster-traits" value={f.traits} onChange={(e) => set("traits", e.target.value)} placeholder="Amphibious. The lurker can breathe air and water." rows={4} className={textarea} />
            </Helped>
            <Helped id="monster-actions" text="Actions (on its turn)" kind="creature" field="actions" draft={() => m} onUse={(v) => set("actions", addParagraph(f.actions, v))} ai={ai} preview={preview}>
              <textarea id="monster-actions" value={f.actions} onChange={(e) => set("actions", e.target.value)} placeholder="Bite. Melee Attack Roll: +5, reach 5 ft. Hit: 8 (1d10 + 3) Piercing damage." rows={5} className={textarea} />
            </Helped>
            <details open={more || undefined} className="group rounded-md border border-border">
              <summary className="min-h-11 cursor-pointer list-none px-3 py-2.5 text-sm font-medium marker:hidden">
                <span aria-hidden="true" className="mr-1 inline-block transition group-open:rotate-90">›</span>
                Bonus actions, reactions and legendary actions
              </summary>
              <div className="flex flex-col gap-3 px-3 pb-3">
                <Area k="bonusActions" text="Bonus actions" f={f} set={set} rows={3} hint="Nimble Escape. It takes the Disengage or Hide action." />
                <Area k="reactions" text="Reactions" f={f} set={set} rows={3} hint="Parry. It adds 2 to its AC against one melee attack." />
                <Area k="legendary" text="Legendary actions" f={f} set={set} rows={3} hint="Tail Swipe. It makes one Tail attack." />
              </div>
            </details>
          </Step>
          <Step n={8} title="Balance" hint="How its numbers compare with official monsters of the same CR. It updates as you type.">
            <BalanceCheck monster={m} />
          </Step>
          <Step n={9} title="Save">
            <SaveBar problems={problems} name={m.name || "it"} onSave={() => run(!!preview, () => saveHomebrew("creature", m))} />
          </Step>
        </>
      }
      preview={<StatBlock m={m} />}
    />
  );
}

/** Spell editor with a live card (T-12.02.03). */
export function SpellEditor({ preview, entries, copied, ai }: { preview?: boolean; entries?: PreviewEntry[]; copied?: Record<string, unknown> | null; ai?: AiReady }) {
  const [s, setS] = useState<SpellCard>(() => copied ? spellToForm(copied) : ({ ...blankSpell(), name: "Brine Lash", description: "A whip of seawater lashes one creature you can see within range. Make a ranged spell attack. On a hit, the target takes 2d8 Cold damage and its Speed is halved until the start of your next turn." }));
  const [image, setImage] = useState(() => safeImage(copied?.image) ?? "");
  const set = <K extends keyof SpellCard>(k: K, v: SpellCard[K]) => setS((x) => ({ ...x, [k]: v }));
  const comp = (c: string, on: boolean) => set("components", on ? [...new Set([...s.components, c])].sort((a, b) => "VSM".indexOf(a) - "VSM".indexOf(b)) : s.components.filter((x) => x !== c));
  const shown: SpellCard = { ...s, duration: s.concentration && s.duration ? `Concentration, ${s.duration.replace(/^Up to/, "up to")}` : s.duration };
  return (
    <Layout
      steps={
        <>
          <Step n={1} title="Start from" hint="Copy a spell to change, or start from nothing.">
            <StartFrom
              kind="spell"
              onCopy={(c) => {
                setS(spellToForm(c.data));
                setImage(safeImage(c.data.image) ?? "");
              }}
              onBlank={() => {
                setS(blankSpell());
                setImage("");
              }}
              preview={preview ? entries : undefined}
            />
          </Step>
          <Step n={2} title="Name and kind">
            <Helped id="spell-name" text="Name" kind="spell" field="name" draft={() => shown} onUse={(v) => set("name", v)} onRandom={() => set("name", randomName("spell"))} ai={ai} preview={preview}>
              <input id="spell-name" value={s.name} onChange={(e) => set("name", e.target.value)} className={`${input} text-lg font-semibold sm:text-lg`} />
            </Helped>
            <div className="grid grid-cols-2 gap-3">
              <label className={label}>
                Level
                <select value={s.level ?? 1} onChange={(e) => set("level", Number(e.target.value))} className={select}>
                  {Array.from({ length: 10 }, (_, i) => (
                    <option key={i} value={i}>
                      {i === 0 ? "Cantrip" : `Level ${i}`}
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                School
                <select value={s.school} onChange={(e) => set("school", e.target.value)} className={select}>
                  {[...new Set([...SCHOOLS, s.school])].filter(Boolean).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className={label}>
              Classes
              <input value={s.classes.join(", ")} onChange={(e) => set("classes", e.target.value.split(",").map((x) => x.trim()).filter(Boolean))} placeholder="Druid, Wizard" className={input} />
            </label>
          </Step>
          <Step n={3} title="Picture" hint="Optional. It shows on its Library page and stat block.">
            <PicturePicker value={image} onChange={setImage} name={s.name} />
          </Step>
          <Step n={4} title="Casting" hint="How it's cast and how long it lasts.">
            <div className="grid grid-cols-2 gap-3">
              <label className={label}>
                Casting time
                <input value={s.casting_time} onChange={(e) => set("casting_time", e.target.value)} placeholder="Action" className={input} />
              </label>
              <label className={label}>
                Range
                <input value={s.range} onChange={(e) => set("range", e.target.value)} placeholder="60 feet" className={input} />
              </label>
            </div>
            <label className={label}>
              Duration
              <input value={s.duration} onChange={(e) => set("duration", e.target.value)} placeholder="Instantaneous" className={input} />
            </label>
            <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <legend className="mb-1 text-sm font-medium">Components</legend>
              {[
                ["V", "Verbal"],
                ["S", "Somatic"],
                ["M", "Material"],
              ].map(([c, long]) => (
                <label key={c} className="flex min-h-9 items-center gap-1.5">
                  <input type="checkbox" checked={s.components.includes(c)} onChange={(e) => comp(c, e.target.checked)} aria-label={c} />
                  {long}
                </label>
              ))}
              <label className="flex min-h-9 items-center gap-1.5">
                <input type="checkbox" checked={s.ritual} onChange={(e) => set("ritual", e.target.checked)} />
                Ritual
              </label>
              <label className="flex min-h-9 items-center gap-1.5">
                <input type="checkbox" checked={s.concentration} onChange={(e) => set("concentration", e.target.checked)} />
                Concentration
              </label>
            </fieldset>
            {s.components.includes("M") && (
              <label className={label}>
                Material
                <input value={s.material} onChange={(e) => set("material", e.target.value)} placeholder="a sliver of charcoal" className={input} />
              </label>
            )}
          </Step>
          <Step n={5} title="What it does">
            <Helped id="spell-effect" text="Effect" kind="spell" field="effect" draft={() => shown} onUse={(v) => set("description", v)} ai={ai} preview={preview}>
              <textarea id="spell-effect" value={s.description} onChange={(e) => set("description", e.target.value)} rows={5} aria-label="What it does" className={textarea} />
            </Helped>
            <label className={label}>
              At higher levels
              <textarea value={s.higher_level} onChange={(e) => set("higher_level", e.target.value)} rows={2} placeholder="Using a Higher-Level Spell Slot. The damage increases by 1d8 for each slot level above 1." className={textarea} />
            </label>
          </Step>
          <Step n={6} title="Save">
            <SaveBar problems={spellProblems(s)} name={s.name || "it"} onSave={() => run(!!preview, () => saveHomebrew("spell", withImage(shown, image)))} />
          </Step>
        </>
      }
      preview={<SpellCardView s={shown} image={image || undefined} />}
    />
  );
}

/** Magic item and weapon editor with a live card (T-12.02.03). */
export function ItemEditor({ preview, entries, copied, ai }: { preview?: boolean; entries?: PreviewEntry[]; copied?: Record<string, unknown> | null; ai?: AiReady }) {
  const [i, setI] = useState<ItemCard>(() => copied ? itemToForm(copied) : ({ ...blankItem(), name: "Tidecaller's Shell", description: "While holding this conch, you can use a Magic action to blow it and learn the time of the next high tide. Once per dawn, you can cast Fog Cloud from it." }));
  const [image, setImage] = useState(() => safeImage(copied?.image) ?? "");
  const set = <K extends keyof ItemCard>(k: K, v: ItemCard[K]) => setI((x) => ({ ...x, [k]: v }));
  const type = splitItemType(i.category);
  return (
    <Layout
      steps={
        <>
          <Step n={1} title="Start from" hint="Copy an item or weapon to change, or start from nothing.">
            <StartFrom
              kind="magic_item"
              onCopy={(c) => {
                setI(itemToForm(c.data));
                setImage(safeImage(c.data.image) ?? "");
              }}
              onBlank={() => {
                setI(blankItem());
                setImage("");
              }}
              preview={preview ? entries : undefined}
            />
          </Step>
          <Step n={2} title="Name and kind">
            <Helped id="item-name" text="Name" kind="magic_item" field="name" draft={() => i} onUse={(v) => set("name", v)} onRandom={() => set("name", randomName("magic_item", Math.random, type.base))} ai={ai} preview={preview}>
              <input id="item-name" value={i.name} onChange={(e) => set("name", e.target.value)} className={`${input} text-lg font-semibold sm:text-lg`} />
            </Helped>
            <div className="grid grid-cols-2 gap-3">
              <label className={label}>
                Type
                <select value={type.base} onChange={(e) => set("category", joinItemType(e.target.value, type.which))} aria-label="Item type" className={select}>
                  {[...new Set([...ITEM_TYPES, type.base])].filter(Boolean).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              {type.base === "Weapon" || type.base === "Armor" ? (
                <BasePicker key={type.base} base={type.base} which={type.which} onChange={(w) => set("category", joinItemType(type.base, w))} />
              ) : (
                <label className={label}>
                  Base item (optional)
                  <input value={type.which} onChange={(e) => set("category", joinItemType(type.base, e.target.value))} className={input} />
                </label>
              )}
              <label className={label}>
                Rarity
                <select value={i.rarity} onChange={(e) => set("rarity", e.target.value)} className={select}>
                  {[...new Set([...RARITIES, i.rarity])].filter(Boolean).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-11 items-center gap-2 self-end text-sm">
                <input type="checkbox" checked={i.attunement} onChange={(e) => set("attunement", e.target.checked)} />
                Requires attunement
              </label>
            </div>
            {i.attunement && (
              <label className={label}>
                Attunement by (optional)
                <input value={i.attunement_by} onChange={(e) => set("attunement_by", e.target.value)} placeholder="by a Druid" className={input} />
              </label>
            )}
          </Step>
          <Step n={3} title="Picture" hint="Optional. It shows on its Library page and stat block.">
            <PicturePicker value={image} onChange={setImage} name={i.name} />
          </Step>
          <Step n={4} title="What it does" hint={type.base === "Weapon" ? "Say its bonus and any extra damage, like “+1 to attack and damage rolls; 2d6 Fire damage on a hit.”" : undefined}>
            <Helped id="item-effect" text="Effect" kind="magic_item" field="effect" draft={() => i} onUse={(v) => set("description", v)} ai={ai} preview={preview}>
              <textarea id="item-effect" value={i.description} onChange={(e) => set("description", e.target.value)} rows={6} aria-label="What it does" className={textarea} />
            </Helped>
          </Step>
          <Step n={5} title="Save">
            <SaveBar problems={itemProblems(i)} name={i.name || "it"} onSave={() => run(!!preview, () => saveHomebrew("magic_item", withImage(i, image)))} />
          </Step>
        </>
      }
      preview={<ItemCardView i={i} image={image || undefined} />}
    />
  );
}

/** Guess the kind of pasted book text: a stat block, a spell or an item. */
function parseText(text: string): Imported | null {
  if (/Armor Class|\bAC\s+\d+/i.test(text) && /Hit Points|\bHP\s+\d+/i.test(text)) {
    const m = parseStatBlock(text).monster;
    return m.name ? { kind: "creature", name: m.name, data: m as unknown as Record<string, unknown> } : null;
  }
  if (/Casting Time/i.test(text)) {
    const s = parseSpell(text).spell;
    return s.name ? { kind: "spell", name: s.name, data: s as unknown as Record<string, unknown> } : null;
  }
  const it = parseItem(text).item;
  return it.name && it.rarity ? { kind: "magic_item", name: it.name, data: it as unknown as Record<string, unknown> } : null;
}

/** Import homebrew from JSON (5e-bits or Open5e) or pasted stat block text (T-12.02.05). */
export function HomebrewImport({ preview }: { preview?: boolean }) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<Imported[]>([]);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const read = () => {
    const t = text.trim();
    if (t.startsWith("{") || t.startsWith("[")) {
      const r = parseHomebrewJson(t);
      if ("error" in r) return (setFound([]), setMsg(r.error));
      setFound(r.entries);
      setMsg(`Found ${r.entries.length} ${r.entries.length === 1 ? "entry" : "entries"}${r.skipped ? `; skipped ${r.skipped} that aren't monsters, spells or items` : ""}.`);
    } else {
      const e = parseText(t);
      setFound(e ? [e] : []);
      setMsg(e ? `Read one ${KIND_LABEL[e.kind].toLowerCase()}. Check it in its editor tab after saving.` : "Couldn't read a stat block, spell or item from that text.");
    }
  };
  const saveAll = () =>
    start(async () => {
      if (preview) return setMsg(`Preview: would save ${found.length} to Homebrew.`);
      let ok = 0;
      const failed: string[] = [];
      for (const e of found) {
        const r = await saveHomebrew(e.kind, e.data);
        if ("error" in r) failed.push(`${e.name}: ${r.error}`);
        else ok++;
      }
      setMsg(`Saved ${ok} of ${found.length} to Homebrew.${failed.length ? ` Not saved: ${failed.slice(0, 5).join("; ")}` : ""}`);
      if (!failed.length) setFound([]);
    });
  return (
    <div className={`${card} flex flex-col gap-3`}>
      <label className={label}>
        Paste JSON or a stat block
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder={'[{ "name": "Bog Wight", "challenge_rating": 3, "armor_class": 14, "hit_points": 45, … }]'} className={`${textarea} font-mono text-xs`} />
      </label>
      <p className="text-xs text-muted">Reads the SRD (5e-bits) and Open5e JSON shapes, one entry or a list, and stat block, spell or item text copied from a PDF.</p>
      <div>
        <button type="button" onClick={read} disabled={!text.trim()} className={buttonQuiet}>
          Read it
        </button>
      </div>
      {msg && (
        <p role="status" className="text-sm text-muted">
          {msg}
        </p>
      )}
      {found.length > 0 && (
        <>
          <ul aria-label="Ready to import" className="flex flex-col divide-y divide-border rounded-md border border-border text-sm">
            {found.slice(0, 50).map((e, n) => (
              <li key={`${e.kind}-${e.name}-${n}`} className="flex justify-between gap-2 px-3 py-2">
                <span className="font-medium">{e.name}</span>
                <span className="text-muted">{KIND_LABEL[e.kind]}</span>
              </li>
            ))}
            {found.length > 50 && <li className="px-3 py-2 text-muted">and {found.length - 50} more</li>}
          </ul>
          <div>
            <button type="button" onClick={saveAll} disabled={pending} className={button}>
              Import {found.length} to Homebrew
            </button>
          </div>
        </>
      )}
    </div>
  );
}
