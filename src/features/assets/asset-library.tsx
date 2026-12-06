"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { button, buttonQuiet, card, input } from "@/components/ui/styles";
import { useDisplaySender } from "@/features/display/sender";
import { matchEntities, type SearchEntry } from "@/features/lore/search";
import type { AssetRow, AssetsApi, LinkRole, UploadStage } from "./api";
import { formatBytes, FREE_STORAGE_BYTES, matchesQuery } from "./files";
import { TokenMaker } from "./token-maker";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSelect } from "@/components/ui/filter-select";
import { tagGroups } from "@/components/ui/filter-groups";

const small = buttonQuiet.replace("px-4", "px-3");
const inputAuto = input.replace("w-full", "w-auto");
const ROLES: LinkRole[] = ["portrait", "token", "map", "handout", "ambience", "other"];
const STAGE: Record<UploadStage, string> = { converting: "Shrinking", uploading: "Uploading", saving: "Saving", done: "Done", error: "Failed" };

type Job = { key: string; name: string; stage: UploadStage; error?: string };

/**
 * Asset library (F-09.01): drop files, they shrink to WebP and get tags from their names;
 * search, tag, link to lore, turn images into battle maps, or show one on the TV.
 */
export function AssetLibrary({
  api,
  worldId,
  initial,
  usage,
  index,
  mapHref,
  handoutsHref = "#",
}: {
  handoutsHref?: string;
  api: AssetsApi;
  worldId: string;
  initial: AssetRow[];
  usage: { bytes: number; files: number };
  index: SearchEntry[];
  mapHref: (id: string) => string;
}) {
  const router = useRouter();
  const tv = useDisplaySender();
  const [assets, setAssets] = useState(initial);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [q, setQ] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [kind, setKind] = useState<string>("all");
  const [asMap, setAsMap] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<"files" | "faces">("files");
  const fileInput = useRef<HTMLInputElement>(null);

  const used = usage.bytes + assets.filter((a) => !initial.some((i) => i.id === a.id)).reduce((n, a) => n + a.bytes, 0) - initial.filter((i) => !assets.some((a) => a.id === i.id)).reduce((n, a) => n + a.bytes, 0);
  const pct = Math.min(100, (used / FREE_STORAGE_BYTES) * 100);
  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of assets) for (const t of a.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    return [...counts];
  }, [assets]);
  const shown = assets.filter((a) => (kind === "all" || a.kind === kind) && (!tag || a.tags.includes(tag)) && (!q || matchesQuery(a, q)));
  const selected = assets.find((a) => a.id === selectedId) ?? null;

  async function uploadAll(files: FileList | File[]) {
    setError("");
    const list = [...files];
    const queued = list.map((f, i) => ({ key: `${Date.now()}-${i}`, name: f.name, stage: "converting" as UploadStage }));
    setJobs((j) => [...queued, ...j].slice(0, 30));
    // Two at a time: fast, and gentle on a phone's memory.
    let next = 0;
    const worker = async () => {
      while (next < list.length) {
        const i = next++;
        const key = queued[i].key;
        const set = (stage: UploadStage, err?: string) => setJobs((all) => all.map((j) => (j.key === key ? { ...j, stage, error: err } : j)));
        try {
          const row = await api.upload({ worldId, file: list[i], asMap, onStage: (s) => set(s) });
          setAssets((all) => [row, ...all]);
        } catch (e) {
          set("error", e instanceof Error ? e.message : "Upload failed");
        }
      }
    };
    await Promise.all([worker(), worker()]);
    router.refresh();
  }

  function patch(id: string, p: Partial<AssetRow>) {
    setAssets((all) => all.map((a) => (a.id === id ? { ...a, ...p } : a)));
  }

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Assets</h1>
          <p className="text-sm text-muted">
            Maps, portraits, handouts and audio for this world.{" "}
            <a className="underline" href={handoutsHref}>
              Write a handout
            </a>
          </p>
        </div>
        <div className="w-full max-w-xs" aria-label="Storage used">
          <div className="flex justify-between text-xs text-muted">
            <span>
              {formatBytes(used)} of {formatBytes(FREE_STORAGE_BYTES)} free storage
            </span>
            <span>{pct.toFixed(0)}%</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2">
            <div className={`h-full ${pct > 85 ? "bg-bad" : "bg-accent"}`} style={{ width: `${Math.max(1, pct)}%` }} />
          </div>
        </div>
      </header>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (e.dataTransfer.files.length) uploadAll(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center ${drag ? "border-accent bg-accent-soft" : "border-border bg-surface"}`}
      >
        <p className="text-sm">Drop images, PDFs or audio here</p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button type="button" className={button} onClick={() => fileInput.current?.click()}>
            Choose files
          </button>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={asMap} onChange={(e) => setAsMap(e.target.checked)} />
            These are battle maps (keep them large)
          </label>
        </div>
        <p className="text-xs text-muted">Images become WebP (up to 2,400 px, maps 6,000 px). Tags come from file names, like “forest_ambush_30x20”.</p>
        <input
          ref={fileInput}
          type="file"
          multiple
          hidden
          aria-label="Upload files"
          accept="image/*,application/pdf,audio/*"
          onChange={(e) => {
            if (e.target.files?.length) uploadAll(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {jobs.length > 0 && (
        <ul aria-label="Uploads" className="flex flex-col gap-1 text-sm">
          {jobs.map((j) => (
            <li key={j.key} className="flex items-center gap-2">
              <span className={`w-20 shrink-0 text-xs ${j.stage === "error" ? "text-bad" : j.stage === "done" ? "text-accent" : "text-muted"}`}>{STAGE[j.stage]}</span>
              <span className="truncate">{j.name}</span>
              {j.error && <span className="truncate text-xs text-bad">{j.error}</span>}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="View" className="flex gap-1">
          <button type="button" aria-pressed={view === "files"} onClick={() => setView("files")} className={`${small} ${view === "files" ? "!border-accent !bg-accent-soft" : ""}`}>
            All files
          </button>
          <button type="button" aria-pressed={view === "faces"} onClick={() => setView("faces")} className={`${small} ${view === "faces" ? "!border-accent !bg-accent-soft" : ""}`}>
            Faces
          </button>
        </div>
        <input className={input.replace("w-full", "w-full max-w-xs")} type="search" aria-label="Search assets" placeholder="Search by name, tag or folder" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Kind" className={inputAuto} value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="all">All kinds</option>
          <option value="image">Images</option>
          <option value="pdf">PDFs</option>
          <option value="audio">Audio</option>
        </select>
        {tags.length > 0 && (
          <FilterSelect
            label="Tag"
            hideLabel
            className="w-full sm:w-52"
            value={tag ?? ""}
            onChange={(v) => setTag(v || null)}
            groups={[
              { options: [{ value: "", label: "All tags" }] },
              ...tagGroups(tags).map((g) => ({
                label: g.label,
                options: g.tags.map(([t, n]) => ({ value: t, label: t, count: n })),
              })),
            ]}
          />
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}

      {view === "faces" && <Faces assets={assets} onPick={(id) => setSelectedId(id)} />}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <ul hidden={view === "faces"} className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4" aria-label="Asset list">
          {shown.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => setSelectedId(a.id)}
                aria-current={selectedId === a.id}
                className={`flex w-full flex-col overflow-hidden rounded-lg border text-left ${selectedId === a.id ? "border-accent ring-2 ring-accent" : "border-border"} bg-surface`}
              >
                <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-surface-2">
                  {a.kind === "image" && a.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- signed Storage URLs
                    <img src={a.thumbUrl} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />
                  ) : (
                    <span className="font-mono text-xs uppercase text-muted">{a.kind}</span>
                  )}
                </div>
                <span className="truncate px-2 pt-1.5 text-sm font-medium">{a.name}</span>
                <span className="truncate px-2 pb-2 text-xs text-muted">
                  {formatBytes(a.bytes)}
                  {a.tags.length ? ` · ${a.tags.slice(0, 3).join(", ")}` : ""}
                </span>
              </button>
            </li>
          ))}
          {!shown.length && <li className="col-span-full">{assets.length ? <p className="text-sm text-muted">Nothing matches.</p> : <EmptyState icon="image" title="No assets yet" hint="Drop a battle map or a portrait above." />}</li>}
        </ul>

        {selected && (
          <AssetDetail
            key={selected.id}
            asset={selected}
            api={api}
            index={index}
            onChange={(p) => patch(selected.id, p)}
            onRemove={() => {
              setAssets((all) => all.filter((a) => a.id !== selected.id));
              setSelectedId(null);
            }}
            onError={setError}
            onMap={async (kind) => {
              const m = await api.createMap({ worldId, assetId: selected.id, name: selected.name, kind });
              router.push(mapHref(m.id));
            }}
            onTv={() => selected.url && tv.show({ mode: "image", src: selected.url, caption: selected.name })}
            onMake={async (file, k) => {
              const row = await api.upload({ worldId, file, asMap: false });
              const links = selected.links.filter((l) => l.role === "portrait" || l.role === "token");
              for (const l of links) await api.link({ assetId: row.id, entityId: l.entityId, role: k });
              setAssets((all) => [{ ...row, tags: [...new Set([...row.tags, k])], links: links.map((l) => ({ ...l, role: k })) }, ...all]);
              setSelectedId(row.id);
            }}
            onOpenTv={tv.openTv}
          />
        )}
      </div>
    </div>
  );
}

function AssetDetail({
  asset: a,
  api,
  index,
  onChange,
  onRemove,
  onError,
  onMap,
  onTv,
  onOpenTv,
  onMake,
}: {
  onMake: (file: File, kind: "token" | "portrait") => Promise<void>;
  asset: AssetRow;
  api: AssetsApi;
  index: SearchEntry[];
  onChange: (p: Partial<AssetRow>) => void;
  onRemove: () => void;
  onError: (m: string) => void;
  onMap: (kind: "battle" | "world") => Promise<void>;
  onTv: () => void;
  onOpenTv: () => void;
}) {
  const [name, setName] = useState(a.name);
  const [tagText, setTagText] = useState(a.tags.join(", "));
  const [folder, setFolder] = useState(a.folder);
  const [license, setLicense] = useState(a.license);
  const [source, setSource] = useState(a.source);
  const [find, setFind] = useState("");
  const [role, setRole] = useState<LinkRole>(a.kind === "audio" ? "ambience" : "portrait");
  const [busy, setBusy] = useState(false);
  const [making, setMaking] = useState(false);
  const hits = find ? matchEntities(index, find, 6) : [];

  const save = async () => {
    const p = { name: name.trim() || a.name, tags: tagText.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean), folder: folder.trim(), license: license.trim(), source: source.trim() };
    onChange(p);
    await api.update(a.id, p).catch((e) => onError(e.message));
  };

  return (
    <aside aria-label={`Asset ${a.name}`} className={`${card} flex w-full flex-col gap-3 lg:sticky lg:top-16 lg:w-96`}>
      {a.kind === "image" && a.url && (
        // eslint-disable-next-line @next/next/no-img-element -- signed Storage URLs
        <img src={a.url} alt={a.name} className="max-h-64 w-full rounded-md bg-surface-2 object-contain" />
      )}
      {a.kind === "audio" && a.url && <audio controls src={a.url} className="w-full" />}
      {a.kind === "pdf" && a.url && (
        <a className="text-sm underline" href={a.url} target="_blank" rel="noreferrer">
          Open PDF
        </a>
      )}
      <p className="text-xs text-muted">
        {formatBytes(a.bytes)}
        {a.width ? ` · ${a.width}×${a.height} px` : ""} · {a.mime}
      </p>
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="text-xs text-muted">
          Name
          <input className={input} value={name} onChange={(e) => setName(e.target.value)} onBlur={save} />
        </label>
        <label className="text-xs text-muted">
          Tags (comma separated)
          <input className={input} value={tagText} onChange={(e) => setTagText(e.target.value)} onBlur={save} />
        </label>
        <label className="text-xs text-muted">
          Folder
          <input className={input} value={folder} onChange={(e) => setFolder(e.target.value)} onBlur={save} placeholder="e.g. Act 1" />
        </label>
        <label className="text-xs text-muted">
          License
          <input className={input} value={license} onChange={(e) => setLicense(e.target.value)} onBlur={save} placeholder="e.g. Patreon personal use, CC BY 4.0" />
        </label>
        <label className="text-xs text-muted">
          Where it came from
          <input className={input} value={source} onChange={(e) => setSource(e.target.value)} onBlur={save} placeholder="Artist, site or link" />
        </label>
      </form>

      <section aria-label="Linked lore" className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Linked to</h3>
        <ul className="flex flex-wrap gap-1">
          {a.links.map((l) => (
            <li key={l.entityId + l.role} className="flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs">
              {l.name} <span className="text-muted">· {l.role}</span>
              <button
                type="button"
                aria-label={`Unlink ${l.name}`}
                className="px-1 text-muted hover:text-text"
                onClick={async () => {
                  onChange({ links: a.links.filter((x) => !(x.entityId === l.entityId && x.role === l.role)) });
                  await api.unlink({ assetId: a.id, entityId: l.entityId, role: l.role }).catch((e) => onError(e.message));
                }}
              >
                ×
              </button>
            </li>
          ))}
          {!a.links.length && <li className="text-xs text-muted">Nothing yet.</li>}
        </ul>
        <div className="flex gap-2">
          <input className={input} aria-label="Find lore to link" placeholder="Link to an NPC, place…" value={find} onChange={(e) => setFind(e.target.value)} />
          <select aria-label="Link as" className={inputAuto} value={role} onChange={(e) => setRole(e.target.value as LinkRole)}>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </div>
        {hits.length > 0 && (
          <ul className="flex flex-col">
            {hits.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  className="w-full rounded px-2 py-1 text-left text-sm hover:bg-surface-2"
                  onClick={async () => {
                    setFind("");
                    onChange({ links: [...a.links, { entityId: h.id, name: h.name, role }] });
                    await api.link({ assetId: a.id, entityId: h.id, role }).catch((e) => onError(e.message));
                  }}
                >
                  {h.name} <span className="text-xs text-muted">{h.type}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {making && a.url && <TokenMaker src={a.url} name={a.links[0]?.name ?? a.name} onClose={() => setMaking(false)} onSave={(file, k) => onMake(file, k).catch((e) => onError(e.message))} />}
      <div className="flex flex-wrap gap-2">
        {a.kind === "image" && (
          <>
            {(["battle", "world"] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={small}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await onMap(k).catch((e) => onError(e.message));
                  setBusy(false);
                }}
              >
                {k === "battle" ? "Make battle map" : "Make world map"}
              </button>
            ))}
            <button type="button" className={small} onClick={onTv}>
              Show on TV
            </button>
            <button type="button" className={small} onClick={() => setMaking(true)}>
              Make token or portrait
            </button>
            <button type="button" className={small} onClick={onOpenTv}>
              Open TV window
            </button>
          </>
        )}
        <button
          type="button"
          className={`${small} text-bad`}
          onClick={async () => {
            if (!window.confirm(`Delete ${a.name}? This removes the file.`)) return;
            await api.remove(a.id).then(onRemove, (e) => onError(e.message));
          }}
        >
          Delete
        </button>
      </div>
    </aside>
  );
}

/** Portrait gallery (T-09.02.03): every NPC or PC with a face, for recognizing them fast. */
function Faces({ assets, onPick }: { assets: AssetRow[]; onPick: (id: string) => void }) {
  const byEntity = new Map<string, { name: string; asset: AssetRow; token?: AssetRow }>();
  for (const a of assets)
    for (const l of a.links) {
      if (l.role !== "portrait" && l.role !== "token") continue;
      const cur = byEntity.get(l.entityId) ?? { name: l.name, asset: a };
      if (l.role === "portrait") cur.asset = a;
      else cur.token = a;
      byEntity.set(l.entityId, cur);
    }
  const faces = [...byEntity.values()].sort((x, y) => x.name.localeCompare(y.name));
  if (!faces.length) return <p className="text-sm text-muted">No faces yet. Link an image to an NPC as its portrait.</p>;
  return (
    <ul aria-label="Faces" className="grid grid-cols-3 gap-3 sm:grid-cols-5 xl:grid-cols-8">
      {faces.map((f) => (
        <li key={f.name}>
          <button type="button" onClick={() => onPick(f.asset.id)} className="flex w-full flex-col items-center gap-1 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- signed Storage URLs */}
            <img loading="lazy" decoding="async" src={(f.token ?? f.asset).thumbUrl ?? ""} alt="" className="aspect-square w-full rounded-full border border-border object-cover" />
            <span className="w-full truncate text-xs font-medium">{f.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
