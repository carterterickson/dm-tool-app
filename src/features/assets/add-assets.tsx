"use client";

import { useMemo, useRef, useState } from "react";
import { button, buttonQuiet, input, select, textarea } from "@/components/ui/styles";
import type { AssetRow, AssetsApi } from "./api";
import { formatBytes, FREE_STORAGE_BYTES } from "./files";
import { estimateBytes, fileType, planImport, readVtt, USE_AS, tagsForUse, type PlanRow, type UseAs } from "./folder";

export type AddExtras = {
  /** Sets a map's grid after import (Dungeondraft files carry their own). */
  setMapGrid?: (mapId: string, cellPx: number) => Promise<void>;
  /** Saves a picture or sound from a web link into Assets on the server. */
  fromLink?: (input: { worldId: string; url: string; asMap: boolean }) => Promise<{ ok: true } | { ok: false; error: string }>;
  /** Paints a picture with AI; it is saved to Assets on the server. */
  paint?: (input: { worldId: string; subject: string; shape: "portrait" | "body" | "scene" }) => Promise<{ ok: true } | { ok: false; error: string }>;
};

type Row = PlanRow & { key: string; file: File; on: boolean; tagText: string; done?: "ok" | "error"; error?: string; uploaded?: AssetRow; mapId?: string };

/** Files from a drop, walking into dropped folders so their paths become tags. */
async function droppedFiles(dt: DataTransfer): Promise<{ file: File; path: string }[]> {
  const out: { file: File; path: string }[] = [];
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => !!e);
  if (!entries.length) return [...dt.files].map((f) => ({ file: f, path: f.name }));
  const walk = async (e: FileSystemEntry, base: string): Promise<void> => {
    if (e.isFile) {
      const file = await new Promise<File>((res, rej) => (e as FileSystemFileEntry).file(res, rej));
      out.push({ file, path: base + e.name });
      return;
    }
    const reader = (e as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
      if (!batch.length) break;
      for (const c of batch) await walk(c, `${base}${e.name}/`);
    }
  };
  for (const e of entries) await walk(e, "");
  return out;
}

/**
 * Add assets (Stage 8, option B): pick files or a whole folder, then one review table. Tags come
 * from folder and file names; "Use as" is guessed (battle map, token, portrait, handout, music);
 * duplicate copies a map pack ships start unticked; one Import button. Shelf: this world, or
 * Library (shows in every world).
 */
export function AddAssets({ api, extras = {}, worldId, usedBytes, preset, onImported, onClose }: { api: AssetsApi; extras?: AddExtras; worldId: string; usedBytes: number; preset?: UseAs; onImported: (rows: AssetRow[], mapIds: string[]) => void; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [library, setLibrary] = useState(false);
  const [skipCopies, setSkipCopies] = useState(true);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const [aiText, setAiText] = useState("");
  const [aiShape, setAiShape] = useState<"portrait" | "body" | "scene">("scene");
  const files = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);

  function load(list: { file: File; path: string }[], skip = skipCopies) {
    const plan = planImport(list.map((f) => ({ path: f.path, size: f.file.size, type: f.file.type })), { preset, skipCopies: skip });
    setRows(plan.map((p, i) => ({ ...p, key: `${Date.now()}-${i}`, file: list[i].file, on: !p.skip, tagText: p.tags.join(", ") })));
    setNote("");
  }

  /** Re-picks which copies to skip, keeping imported rows and the DM's edits as they are. */
  function replan(skip: boolean) {
    const plan = planImport(rows.map((r) => ({ path: r.path, size: r.file.size, type: r.file.type })), { preset, skipCopies: skip });
    setRows(rows.map((r, i) => (r.done === "ok" ? r : { ...r, skip: plan[i].skip, on: !plan[i].skip && r.supported })));
  }

  const chosen = rows.filter((r) => r.on && r.supported && r.done !== "ok");
  const estimate = chosen.reduce((n, r) => n + estimateBytes(r.file.size, fileType(r.path, r.file.type)), 0);
  const left = FREE_STORAGE_BYTES - usedBytes;
  const top = useMemo(() => rows[0]?.path.split("/")[0], [rows]);
  const patch = (key: string, p: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...p } : r)));

  async function importAll() {
    setBusy(true);
    const made: AssetRow[] = [];
    const maps: string[] = [];
    let next = 0;
    const list = chosen;
    const worker = async () => {
      while (next < list.length) {
        const r = list[next++];
        try {
          let file = r.file;
          let vtt: ReturnType<typeof readVtt> = null;
          if (/\.(dd2vtt|uvtt|df2vtt)$/i.test(r.path)) {
            vtt = readVtt(JSON.parse(await r.file.text()));
            if (!vtt) throw new Error("Not a Dungeondraft export");
            const bytes = Uint8Array.from(atob(vtt.image), (ch) => ch.charCodeAt(0));
            file = new File([bytes], r.path.split("/").pop()!.replace(/\.\w+$/, ".png"), { type: "image/png" });
          }
          const asMap = r.useAs === "map";
          // A retry picks up where the failed try stopped, so a file is never uploaded twice.
          const row = r.uploaded ?? (await api.upload({ worldId, file, asMap }));
          if (!r.uploaded) patch(r.key, { uploaded: row });
          const tags = [...new Set([...r.tagText.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean), ...tagsForUse(r.useAs, library)])].slice(0, 30);
          const p = { name: r.name, tags, folder: r.folder };
          await api.update(row.id, p);
          made.push({ ...row, ...p });
          if (asMap) {
            const mapId = r.mapId ?? (await api.createMap({ worldId, assetId: row.id, name: r.name })).id;
            if (!r.mapId) patch(r.key, { mapId });
            maps.push(mapId);
            if (vtt && extras.setMapGrid && row.width && vtt.cols) await extras.setMapGrid(mapId, row.width / vtt.cols);
          }
          patch(r.key, { done: "ok", error: undefined });
        } catch (e) {
          patch(r.key, { done: "error", error: e instanceof Error ? e.message : "Failed" });
        }
      }
    };
    await Promise.all([worker(), worker()]);
    setBusy(false);
    setNote(`Imported ${made.length} of ${list.length}.${maps.length ? ` ${maps.length} became battle maps.` : ""}`);
    onImported(made, maps);
  }

  return (
    <section aria-label="Add assets" className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">Add assets</h2>
        <span className="text-sm text-muted">Tags come from folder and file names. Nothing is sent to AI.</span>
        <button type="button" className={`${buttonQuiet} ml-auto`} onClick={onClose}>
          Close
        </button>
      </header>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={async (e) => {
          e.preventDefault();
          setDrag(false);
          load(await droppedFiles(e.dataTransfer));
        }}
        className={`flex flex-col items-center gap-2 rounded-lg border-2 border-dashed p-5 text-center ${drag ? "border-accent bg-accent-soft" : "border-border"}`}
      >
        <p className="text-sm">Drop files or a whole folder here</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className={button} onClick={() => files.current?.click()}>
            Choose files
          </button>
          <button type="button" className={buttonQuiet} onClick={() => folder.current?.click()}>
            Choose a folder
          </button>
        </div>
        <input ref={files} type="file" multiple hidden aria-label="Choose files" accept="image/*,application/pdf,audio/*,.dd2vtt,.uvtt,.df2vtt" onChange={(e) => (e.target.files?.length && load([...e.target.files].map((f) => ({ file: f, path: f.name }))), (e.target.value = ""))} />
        <input
          ref={(el) => {
            folder.current = el;
            el?.setAttribute("webkitdirectory", "");
          }}
          type="file"
          multiple
          hidden
          aria-label="Choose a folder"
          onChange={(e) => (e.target.files?.length && load([...e.target.files].map((f) => ({ file: f, path: f.webkitRelativePath || f.name }))), (e.target.value = ""))}
        />
      </div>

      {rows.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-semibold">
              {rows.length} files{top && rows.some((r) => r.path.includes("/")) ? ` from “${top}”` : ""}
            </p>
            <label className="flex items-center gap-2 text-sm">
              Shelf
              <select className={select.replace("w-full", "w-auto")} value={library ? "library" : "world"} onChange={(e) => setLibrary(e.target.value === "library")}>
                <option value="world">This world</option>
                <option value="library">Library (every world)</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={skipCopies}
                onChange={(e) => {
                  setSkipCopies(e.target.checked);
                  replan(e.target.checked);
                }}
              />
              Skip extra copies of the same map
            </label>
            <button type="button" className={`${button} ml-auto`} disabled={busy || !chosen.length || estimate > left} onClick={importAll}>
              {busy ? "Importing…" : `Import ${chosen.length}`}
            </button>
          </div>
          <p className={`text-sm ${estimate > left ? "text-bad" : "text-muted"}`} role="status">
            About {formatBytes(estimate)} after shrinking · {formatBytes(Math.max(0, left))} of free storage left
            {estimate > left ? ". Untick some files or pick fewer copies." : "."}
            {note && <span className="ml-1 font-semibold text-text">{note}</span>}
          </p>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="bg-surface-2 text-left text-xs text-muted">
                <tr>
                  <th className="w-10 p-2">
                    <span className="sr-only">Import</span>
                  </th>
                  <th className="p-2">File</th>
                  <th className="p-2">Tags</th>
                  <th className="w-40 p-2">Use as</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className={`border-t border-border ${r.on ? "" : "text-muted"}`}>
                    <td className="p-2 align-top">
                      <input type="checkbox" aria-label={`Import ${r.name}`} checked={r.on} disabled={!r.supported || r.done === "ok"} onChange={(e) => patch(r.key, { on: e.target.checked })} />
                    </td>
                    <td className="p-2 align-top">
                      <input className={input} aria-label={`Name of ${r.path}`} value={r.name} onChange={(e) => patch(r.key, { name: e.target.value })} disabled={r.done === "ok"} />
                      <span className="mt-1 block truncate text-xs text-muted" title={r.path}>
                        {r.folder ? `${r.folder}/` : ""}
                        {r.path.split("/").pop()} · {formatBytes(r.file.size)}
                      </span>
                      {r.skip && <span className="block text-xs text-muted">{r.skip}</span>}
                      {r.done === "ok" && <span className="block text-xs text-accent">Imported</span>}
                      {r.done === "error" && <span className="block text-xs text-bad">{r.error}</span>}
                    </td>
                    <td className="p-2 align-top">
                      <input className={input} aria-label={`Tags for ${r.name}`} value={r.tagText} onChange={(e) => patch(r.key, { tagText: e.target.value })} disabled={r.done === "ok"} />
                    </td>
                    <td className="p-2 align-top">
                      <select className={select} aria-label={`Use ${r.name} as`} value={r.useAs} onChange={(e) => patch(r.key, { useAs: e.target.value as UseAs })} disabled={r.done === "ok"}>
                        {USE_AS.map((u) => (
                          <option key={u.value} value={u.value}>
                            {u.label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {rows.length === 0 && note && (
        <p className="text-sm font-semibold" role="status">
          {note}
        </p>
      )}

      <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
        {extras.fromLink && (
          <form
            className="flex flex-col gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const r = await extras.fromLink!({ worldId, url: link.trim(), asMap: preset === "map" }).catch(() => ({ ok: false as const, error: "Couldn't fetch that link." }));
              setBusy(false);
              setNote(r.ok ? "Saved from the link." : r.error);
              if (r.ok) {
                setLink("");
                onImported([], []);
              }
            }}
          >
            <label className="text-sm font-medium" htmlFor="add-link">
              From a link
            </label>
            <div className="flex gap-2">
              <input id="add-link" className={input} type="url" placeholder="https://… .png, .jpg, .mp3 or .pdf" value={link} onChange={(e) => setLink(e.target.value)} />
              <button type="submit" className={buttonQuiet} disabled={busy || !/^https:\/\//.test(link.trim())}>
                Save
              </button>
            </div>
          </form>
        )}
        {extras.paint && (
          <form
            className="flex flex-col gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const r = await extras.paint!({ worldId, subject: aiText, shape: aiShape }).catch(() => ({ ok: false as const, error: "Couldn't make a picture." }));
              setBusy(false);
              setNote(r.ok ? "Painted and saved to Assets." : r.error);
              if (r.ok) {
                setAiText("");
                onImported([], []);
              }
            }}
          >
            <label className="text-sm font-medium" htmlFor="add-ai">
              Paint one with AI
            </label>
            <textarea id="add-ai" className={textarea} rows={2} maxLength={300} placeholder="An old dwarf blacksmith with a burned beard" value={aiText} onChange={(e) => setAiText(e.target.value)} />
            <div className="flex gap-2">
              <select aria-label="Picture shape" className={select.replace("w-full", "w-auto")} value={aiShape} onChange={(e) => setAiShape(e.target.value as typeof aiShape)}>
                <option value="portrait">Portrait</option>
                <option value="body">Full body</option>
                <option value="scene">Wide scene</option>
              </select>
              <button type="submit" className={buttonQuiet} disabled={busy || aiText.trim().length < 2}>
                {busy ? "Painting…" : "Paint"}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
