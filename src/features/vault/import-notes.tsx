"use client";

import Link from "next/link";
import { useMemo, useState, type ClipboardEvent } from "react";
import { button, buttonQuiet, input } from "@/components/ui/styles";
import { TypeBadge } from "@/features/lore/mention-textarea";
import { LORE_TYPES, typeDef } from "@/features/lore/registry";
import type { ImportItem } from "./actions";
import { htmlToMarkdown, mhtToHtml, pastedPage, pdfPageToMarkdown, safeTitle, splitTitle } from "./onenote";
import { parseVault, planImport, type Existing, type VaultFile } from "./parse";

export type ImportApi = {
  importNotes: (worldId: string, items: ImportItem[]) => Promise<{ created: number }>;
  relinkImported: (worldId: string, rows: { id: string; md: string; dmMd: string }[]) => Promise<{ links: number }>;
};

type Report = { created: number; skipped: number; links: number; unresolved: { name: string; count: number }[]; images: number; toSort: number };

const h2 = "eyebrow";
const box = "flex flex-col gap-3 rounded-lg border border-border bg-surface p-4";

/** A OneNote page saved as PDF (Mac: File → Save as PDF), read from its text layer. */
async function readOneNotePdf(f: File, path: string): Promise<VaultFile> {
  const { openPdf, layerItems } = await import("@/features/library/ocr");
  const doc = await openPdf(f);
  const pages = [];
  for (let p = 1; p <= Math.min(doc.numPages, 60); p++) pages.push(await layerItems(doc, p));
  const { title, md } = pdfPageToMarkdown(pages, f.name);
  const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "";
  return { path: `${dir}${safeTitle(title)}.md`, text: md, onenote: true };
}

/** Windows OneNote section export (.mht): one note per page title. */
async function readMht(f: File): Promise<VaultFile[]> {
  const md = htmlToMarkdown(mhtToHtml(await f.text()));
  const pages = md.split(/^(?=# )/m).filter((x) => x.trim());
  return pages.map((page) => {
    const { title, md: body } = splitTitle(page, f.name.replace(/\.mht(ml)?$/i, ""));
    return { path: `${safeTitle(title)}.md`, text: body, onenote: true };
  });
}

async function readFiles(list: FileList | File[]): Promise<VaultFile[]> {
  const out: VaultFile[] = [];
  for (const f of [...list]) {
    const path = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
    if (/\.pdf$/i.test(f.name) && f.size < 40_000_000) out.push(await readOneNotePdf(f, path));
    else if (/\.mht(ml)?$/i.test(f.name) && f.size < 40_000_000) out.push(...(await readMht(f)));
    else if (f.size < 2_000_000) out.push({ path, text: /\.(md|markdown|txt)$/i.test(f.name) ? await f.text() : "" });
  }
  return out;
}


/**
 * Notes import (F-13.01): pick an Obsidian vault or Markdown files, map folders to types,
 * check the preview, import. Wikilinks become entity links.
 */
export function ImportNotes({ worldId, existing, api, initialFiles }: { worldId: string; existing: Existing[]; api: ImportApi; initialFiles?: VaultFile[] }) {
  const [files, setFiles] = useState<VaultFile[]>(initialFiles ?? []);
  const [split, setSplit] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [noteTypes, setNoteTypes] = useState<Record<string, string>>({});
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; step: string } | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");

  const parsed = useMemo(() => parseVault(files, { splitHeadings: split }), [files, split]);
  // Placeholder ids while previewing; real UUIDs are drawn when the import runs.
  const plan = useMemo(() => {
    let n = 0;
    return planImport(parsed.notes, existing, () => `new-${n++}`);
  }, [parsed, existing]);
  const notes = plan.planned.map((n) => ({ ...n, type: noteTypes[n.key] ?? (n.plain ? n.type : overrides[n.folder] ?? n.type) }));
  const oneNote = plan.planned.some((n) => n.plain);
  const fresh = notes.filter((n) => !n.duplicateOf);
  const folders = useMemo(() => {
    const m = new Map<string, { count: number; type: string }>();
    for (const n of plan.planned) {
      if (n.plain) continue;
      const cur = m.get(n.folder);
      m.set(n.folder, { count: (cur?.count ?? 0) + 1, type: cur?.type ?? n.type });
    }
    return [...m].sort((a, b) => b[1].count - a[1].count);
  }, [plan]);

  const pick = async (list: FileList | null) => {
    if (!list?.length) return;
    setReport(null);
    setOverrides({});
    setNoteTypes({});
    setError("");
    setReading(true);
    try {
      setFiles(await readFiles(list));
    } catch (e) {
      setError(`Couldn't read those files: ${e instanceof Error ? e.message : "unknown error"}.`);
    } finally {
      setReading(false);
    }
  };

  const paste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    e.preventDefault();
    const page = pastedPage(e.clipboardData.getData("text/html"), e.clipboardData.getData("text/plain"));
    if (!page) return;
    setReport(null);
    // Each paste adds a page; pasting the same title again replaces it.
    setFiles((f) => [...f.filter((x) => !(x.onenote && x.path === page.path)), page]);
  };

  const run = async () => {
    setError("");
    try {
      const ids = new Map(fresh.map((n) => [n.id, crypto.randomUUID()]));
      const swap = (md: string) => md.replace(/\]\((new-\d+)\)/g, (m, tmp: string) => (ids.has(tmp) ? `](${ids.get(tmp)})` : m));
      const items: ImportItem[] = fresh.map((n) => ({
        id: ids.get(n.id)!,
        type: n.type,
        name: n.name,
        summary: n.summary,
        status: n.status,
        tags: n.type === "inbox" ? n.tags : n.tags.filter((t) => t !== "needs-sorting"),
        aliases: n.aliases,
        md: swap(n.md),
        dmMd: swap(n.dmMd),
        guesses: n.type === "inbox" ? (n.guesses ?? ["npc", "location", "lore"]) : undefined,
      }));
      for (let i = 0; i < items.length; i += 50) {
        setProgress({ done: i, total: items.length, step: "Creating entries" });
        await api.importNotes(worldId, items.slice(i, i + 50));
      }
      let links = 0;
      for (let i = 0; i < items.length; i += 100) {
        setProgress({ done: i, total: items.length, step: "Linking" });
        links += (await api.relinkImported(worldId, items.slice(i, i + 100).map((x) => ({ id: x.id, md: x.md, dmMd: x.dmMd })))).links;
      }
      setReport({ created: items.length, skipped: notes.length - fresh.length, links, unresolved: plan.unresolved, images: notes.reduce((a, n) => a + n.images, 0), toSort: items.filter((i) => i.type === "inbox").length });
      setFiles([]);
    } catch (e) {
      setError(`Import stopped: ${e instanceof Error ? e.message : "unknown error"}. Entries already created stay; re-running skips them.`);
    } finally {
      setProgress(null);
    }
  };

  if (report)
    return (
      <section className={box} aria-labelledby="report">
        <h2 id="report" className="text-lg font-semibold">Import finished</h2>
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {[
            ["Created", report.created],
            ["Links made", report.links],
            ["Already existed", report.skipped],
            ["Images skipped", report.images],
            ...(report.toSort ? [["To sort in inbox", report.toSort] as const] : []),
          ].map(([k, v]) => (
            <div key={k} className="rounded-md bg-surface-2 p-3">
              <dt className="text-muted">{k}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {report.unresolved.length > 0 && (
          <div className="flex flex-col gap-1 text-sm">
            <h3 className={h2}>Links to notes that weren&apos;t in the import ({report.unresolved.length})</h3>
            <p className="text-muted">They stay as plain text. Create these and @-link them later if they matter.</p>
            <p>{report.unresolved.slice(0, 30).map((u) => `${u.name}${u.count > 1 ? ` (${u.count})` : ""}`).join(", ")}</p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Link href={`/w/${worldId}/lore?tag=imported`} className={button}>See imported lore</Link>
          {report.toSort > 0 && <Link href={`/w/${worldId}/inbox`} className={buttonQuiet}>Sort {report.toSort} in the inbox</Link>}
          <button type="button" className={buttonQuiet} onClick={() => setReport(null)}>Import more</button>
        </div>
      </section>
    );

  return (
    <div className="flex flex-col gap-4">
      <section className={box} aria-labelledby="pick">
        <h2 id="pick" className={h2}>1. Choose your notes</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex min-w-0 flex-col gap-1 rounded-md border border-dashed border-border p-3 text-sm">
            <span className="font-medium">Obsidian vault or notes folder</span>
            <span className="text-muted">Folders become entity types. Attachments are skipped.</span>
            <input
              type="file"
              className="mt-1 max-w-full text-sm"
              webkitdirectory=""
              multiple
              onChange={(e) => pick(e.target.files)}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1 rounded-md border border-dashed border-border p-3 text-sm">
            <span className="font-medium">Markdown files</span>
            <span className="text-muted">Google Docs: File → Download → Markdown (.md).</span>
            <input type="file" accept=".md,.markdown,.txt" multiple className="mt-1 max-w-full text-sm" onChange={(e) => pick(e.target.files)} />
          </label>
          <label className="flex min-w-0 flex-col gap-1 rounded-md border border-dashed border-border p-3 text-sm sm:col-span-2">
            <span className="font-medium">OneNote pages</span>
            <span className="text-muted">
              PDFs from OneNote (Mac: File → Save as PDF, one per page; pick them all at once) or a Windows section export (.mht). Each page is sorted into NPCs, places, factions and more; unclear ones go to your inbox.
            </span>
            <input type="file" accept=".pdf,.mht,.mhtml" multiple className="mt-1 max-w-full text-sm" onChange={(e) => pick(e.target.files)} />
          </label>
          <div className="flex min-w-0 flex-col gap-1 sm:col-span-2">
            <span id="paste-label" className="text-sm font-medium">Or paste a OneNote page</span>
            <textarea
              aria-labelledby="paste-label"
              value=""
              onChange={() => {}}
              onPaste={paste}
              rows={2}
              className={`${input} min-h-16 border-dashed`}
              placeholder="In OneNote, click the page, press ⌘A twice and ⌘C. Then click here and press ⌘V. Repeat for each page."
            />
            {files.some((f) => f.onenote) && (
              <span className="text-xs text-muted">{files.filter((f) => f.onenote).length} OneNote pages ready.</span>
            )}
          </div>
        </div>
        {reading && <p className="text-sm text-muted" role="status">Reading pages…</p>}
        {!files.length && error && <p role="alert" className="text-sm text-bad">{error}</p>}
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="size-5" checked={split} onChange={(e) => setSplit(e.target.checked)} />
          One entry per heading (for one big document with a section per NPC or place)
        </label>
      </section>

      {files.length > 0 && (
        <>
          {folders.length > 0 && <section className={box} aria-labelledby="map">
            <h2 id="map" className={h2}>2. What is in each folder</h2>
            <p className="text-sm text-muted">
              {parsed.notes.length} notes found{parsed.skipped.length > 0 && `, ${parsed.skipped.length} other ${parsed.skipped.length === 1 ? "file" : "files"} skipped`}. A note&apos;s own <code>type:</code> line wins over its folder.
            </p>
            <ul className="flex flex-col divide-y divide-border">
              {folders.map(([folder, f]) => (
                <li key={folder} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 truncate font-medium">{folder}</span>
                  <span className="text-sm text-muted">{f.count} {f.count === 1 ? "note" : "notes"}</span>
                  <label className="sr-only" htmlFor={`type-${folder}`}>Type for {folder}</label>
                  <select id={`type-${folder}`} value={overrides[folder] ?? f.type} onChange={(e) => setOverrides((o) => ({ ...o, [folder]: e.target.value }))} className={`${input} w-40`}>
                    {LORE_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                  </select>
                </li>
              ))}
            </ul>
          </section>}

          <section className={box} aria-labelledby="preview">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="preview" className={h2}>{folders.length > 0 ? 3 : 2}. Check and import</h2>
              <span className="text-sm text-muted">
                {fresh.length} new · {notes.length - fresh.length} already in this world · {plan.linked} links{oneNote ? ` · ${fresh.filter((n) => n.type === "inbox").length} to sort` : ` · ${plan.unresolved.length} unmatched`}
              </span>
            </div>
            <ul className="flex max-h-96 flex-col divide-y divide-border overflow-auto text-sm">
              {notes.slice(0, 200).map((n) => (
                <li key={n.key} className={`flex flex-wrap items-start gap-2 py-2 sm:flex-nowrap ${n.duplicateOf ? "opacity-60" : ""}`}>
                  <TypeBadge type={n.type} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {n.name}
                      {n.duplicateOf && <span className="ml-2 text-xs font-normal text-muted">already exists, skipped</span>}
                      {n.dmMd && <span className="ml-2 rounded bg-dm-only-soft px-1 text-xs font-normal text-dm-only">DM note</span>}
                    </p>
                    <p className="truncate text-muted">{n.summary || "No summary"}</p>
                  </div>
                  {n.plain && !n.duplicateOf ? (
                    <>
                      <label className="sr-only" htmlFor={`nt-${n.key}`}>Type for {n.name}</label>
                      <select id={`nt-${n.key}`} value={n.type} onChange={(e) => setNoteTypes((o) => ({ ...o, [n.key]: e.target.value }))} className={`${input} ml-8 w-[calc(100%-2rem)] sm:ml-0 sm:w-40 sm:shrink-0`}>
                        <option value="inbox">Sort later (inbox)</option>
                        {LORE_TYPES.filter((t) => t.key !== "inbox").map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                      </select>
                    </>
                  ) : (
                    <span className="hidden shrink-0 text-xs text-muted sm:inline">{typeDef(n.type).label}</span>
                  )}
                </li>
              ))}
            </ul>
            {notes.length > 200 && <p className="text-xs text-muted">Showing 200 of {notes.length}.</p>}
            {error && <p role="alert" className="text-sm text-bad">{error}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={!fresh.length || !!progress} onClick={run} className={button}>
                {progress ? `${progress.step}… ${progress.done}/${progress.total}` : `Import ${fresh.length} notes`}
              </button>
              <span className="text-xs text-muted">Imported notes are DM-only and tagged #imported.</span>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
