"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { button, buttonQuiet, card, input } from "@/components/ui/styles";
import { useDisplaySender } from "@/features/display/sender";
import { matchEntities, type SearchEntry } from "@/features/lore/search";
import type { AssetRow, AssetsApi, LinkRole } from "./api";
import { ASSET_GROUPS, assetEntity, assetGroup, baseName, faceFirst, formatBytes, FREE_STORAGE_BYTES, matchesQuery } from "./files";
import { TokenMaker } from "./token-maker";
import { AddAssets, type AddExtras } from "./add-assets";
import type { UseAs } from "./folder";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSelect } from "@/components/ui/filter-select";
import { tagGroups } from "@/components/ui/filter-groups";

const small = buttonQuiet.replace("px-4", "px-3");
const inputAuto = input.replace("w-full", "w-auto");
const GROUP_PEEK = 8;
const TYPE_LABEL: Record<string, string> = { pc: "PC", npc: "NPC", creature: "Creature", deity: "God", faction: "Faction", location: "Place", item: "Item", clue: "Clue" };
/** Entry types a picture can show, for matching a file name to an entry. */
const PICTURED = new Set(Object.keys(TYPE_LABEL));
const ROLES: LinkRole[] = ["portrait", "token", "map", "handout", "ambience", "other"];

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
  library = [],
  extras,
  addOpen = false,
  preset,
  initialTag,
  copyToWorld,
  modelsHref,
  waitingModels = 0,
}: {
  /** The 3D build list; the 3D models section links there (#437). */
  modelsHref?: string;
  waitingModels?: number;
  /** Library shelf: assets from your other worlds tagged "library". */
  library?: AssetRow[];
  extras?: AddExtras;
  /** Open the Add panel on arrival (?add=1, or ?add=map from Maps' Import). */
  addOpen?: boolean;
  preset?: UseAs;
  initialTag?: string;
  copyToWorld?: (assetId: string) => Promise<{ id: string }>;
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
  // After a refresh (link import, AI picture, Library copy) the server sends new rows: add them.
  const [lastInitial, setLastInitial] = useState(initial);
  if (lastInitial !== initial) {
    setLastInitial(initial);
    setAssets((all) => [...initial.filter((i) => !all.some((a) => a.id === i.id)), ...all]);
  }
  const [q, setQ] = useState("");
  const [tag, setTag] = useState<string | null>(initialTag ?? null);
  const [kind, setKind] = useState<string>("all");
  const [shelf, setShelf] = useState<"world" | "library">("world");
  const [adding, setAdding] = useState(addOpen);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<"files" | "faces">("files");
  const [expanded, setExpanded] = useState<string | null>(null);
  const entityOf = useMemo(() => {
    const byId = new Map(index.map((e) => [e.id, e]));
    const byName = new Map<string, SearchEntry>();
    for (const e of index) if (PICTURED.has(e.type)) for (const n of [e.name, ...e.aliases]) if (!byName.has(baseName(n))) byName.set(baseName(n), e);
    return (a: AssetRow) => assetEntity(a, byId, byName);
  }, [index]);

  const used = usage.bytes + assets.filter((a) => !initial.some((i) => i.id === a.id)).reduce((n, a) => n + a.bytes, 0) - initial.filter((i) => !assets.some((a) => a.id === i.id)).reduce((n, a) => n + a.bytes, 0);
  const pct = Math.min(100, (used / FREE_STORAGE_BYTES) * 100);
  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of shelf === "library" ? library : assets) for (const t of a.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    return [...counts];
  }, [assets, library, shelf]);
  const pool = shelf === "library" ? library : assets;
  const shown = pool.filter((a) => (kind === "all" || a.kind === kind) && (!tag || a.tags.includes(tag)) && (!q || matchesQuery(a, q)));
  const selected = pool.find((a) => a.id === selectedId) ?? null;
  const filtering = kind !== "all" || !!tag || !!q;
  const [open, setOpen] = useState<Set<string>>(new Set());

  function patch(id: string, p: Partial<AssetRow>) {
    setAssets((all) => all.map((a) => (a.id === id ? { ...a, ...p } : a)));
  }

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      {/* Add sits top right of the title, storage meter under it, like every page's main action (#499 pick A). */}
      <header className="flex flex-col gap-1">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Assets</h1>
          <button type="button" className={button} onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
            + Add files
          </button>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <p className="text-sm text-muted">
            Maps, portraits, handouts and audio for this world.{" "}
            <a className="underline" href={handoutsHref}>
              Write a handout
            </a>
          </p>
          <div className="w-44" aria-label="Storage used">
            <div className="flex justify-between gap-2 text-xs text-muted">
              <span>
                {formatBytes(used)} of {formatBytes(FREE_STORAGE_BYTES)}
              </span>
              <span>{pct.toFixed(0)}%</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className={`h-full ${pct > 85 ? "bg-bad" : "bg-accent"}`} style={{ width: `${Math.max(1, pct)}%` }} />
            </div>
          </div>
        </div>
      </header>

      {adding && (
        <AddAssets
          api={api}
          extras={extras}
          worldId={worldId}
          usedBytes={used}
          preset={preset}
          onClose={() => setAdding(false)}
          onImported={(rows) => {
            setAssets((all) => [...rows, ...all.filter((a) => !rows.some((r) => r.id === a.id))]);
            router.refresh();
          }}
        />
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
        <select aria-label="Shelf" className={inputAuto} value={shelf} onChange={(e) => (setShelf(e.target.value as "world" | "library"), setSelectedId(null))}>
          <option value="world">This world</option>
          <option value="library">Library ({library.length})</option>
        </select>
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
        <div hidden={view === "faces"} className="flex flex-1 flex-col gap-6" aria-label="Asset list">
          {ASSET_GROUPS.map((g) => {
            const items = shown.filter((a) => assetGroup(a, entityOf(a)?.type) === g);
            if (g === "3D models" && shelf === "world" && !filtering && modelsHref) {
              if (!items.length)
                return (
                  <section key={g} aria-label={g} className="flex flex-col gap-1">
                    <h2 className="text-base font-semibold">
                      3D models <span className="text-sm font-normal text-muted">0</span>
                    </h2>
                    <p className="text-sm text-muted">
                      No finished models yet.{" "}
                      <Link className="underline" href={modelsHref}>
                        Open the 3D build list{waitingModels ? ` (${waitingModels} waiting)` : ""}
                      </Link>
                    </p>
                  </section>
                );
            }
            if (!items.length) return null;
            // A person's (or place's) pictures stack into one card named after the entry (#499).
            const cards: { key: string; first: AssetRow; all: AssetRow[]; entity: SearchEntry | null }[] = [];
            const at = new Map<string, number>();
            for (const a of items) {
              const e = g === "3D models" || g === "Audio" ? null : entityOf(a);
              const k = e ? `e:${e.id}` : `a:${a.id}`;
              if (at.has(k)) {
                const c = cards[at.get(k)!];
                c.all.push(a);
                // The entry's own portrait covers the stack.
                if (e && a.links.some((l) => l.entityId === e.id && l.role === "portrait")) c.first = a;
              }
              else {
                at.set(k, cards.length);
                cards.push({ key: k, first: a, all: [a], entity: e });
              }
            }
            // Grouped from the start (Carter, #372): each type shows its newest few until opened, unless you're filtering.
            const all = filtering || open.has(g);
            const tiles = cards.flatMap((c) =>
              c.all.length > 1 && expanded === c.key
                ? c.all.map((a, i) => ({ a, stack: 0, title: a.name, sub: i === 0 ? `${c.entity?.name} · ${c.all.length} pictures` : "", fold: i === 0 ? c.key : "" }))
                : [{ a: c.first, stack: c.all.length > 1 ? c.all.length : 0, title: c.entity && c.all.length > 1 ? c.entity.name : c.first.name, sub: "", fold: c.all.length > 1 ? c.key : "", entity: c.entity }],
            );
            return (
              <section key={g} aria-label={g} className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-base font-semibold">
                    {g} <span className="text-sm font-normal text-muted">{cards.length}</span>
                  </h2>
                  {cards.length > GROUP_PEEK && !filtering && (
                    <button type="button" className="text-sm underline" onClick={() => setOpen((o) => new Set(o.has(g) ? [...o].filter((x) => x !== g) : [...o, g]))}>
                      {all ? "Show fewer" : `Show all ${cards.length}`}
                    </button>
                  )}
                </div>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                  {(all ? tiles : tiles.slice(0, GROUP_PEEK)).map(({ a, stack, title, fold }) => {
                    const e = entityOf(a);
                    const token = a.links.some((l) => l.role === "token");
                    const what = [e ? TYPE_LABEL[e.type] ?? null : null, token ? "Map token" : null, a.usedIn?.length ? `Used in ${a.usedIn.length}` : null].filter(Boolean).join(" · ");
                    return (
                      <li key={a.id} className={stack ? "pr-2 pb-2" : ""}>
                        <button
                          type="button"
                          onClick={() => (stack ? (setExpanded(fold), setSelectedId(a.id)) : setSelectedId(a.id))}
                          aria-current={selectedId === a.id}
                          aria-label={stack ? `${title}: ${stack} pictures` : undefined}
                          className={`relative flex w-full flex-col overflow-hidden rounded-lg border text-left ${selectedId === a.id ? "border-accent ring-2 ring-accent" : "border-border"} bg-surface ${stack ? "shadow-[4px_4px_0_-1px_var(--surface),4px_4px_0_0_var(--border),8px_8px_0_-1px_var(--surface),8px_8px_0_0_var(--border)]" : ""}`}
                        >
                          <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-surface-2">
                            {/* A 3D model's thumbUrl is its render; other non-images only have their own file URL. */}
                            {a.thumbUrl && (a.kind === "image" || a.thumbUrl !== a.url) ? (
                              // eslint-disable-next-line @next/next/no-img-element -- signed Storage URLs
                              <img src={a.thumbUrl} alt="" className={`absolute inset-0 size-full object-cover ${faceFirst(a) ? "object-top" : ""}`} loading="lazy" />
                            ) : (
                              <span className="font-mono text-xs uppercase text-muted">{a.kind}</span>
                            )}
                            {stack > 0 && <span className="absolute top-1.5 right-1.5 rounded-full bg-black/70 px-2 text-xs font-semibold text-white">{stack}</span>}
                          </div>
                          <span className="truncate px-2 pt-1.5 text-sm font-medium">{title}</span>
                          <span className="truncate px-2 pb-2 text-xs text-muted">
                            {a.world ? `${a.world} · ` : ""}
                            {stack ? `${what ? `${what} · ` : ""}${stack} pictures` : what || (a.tags.length ? a.tags.slice(0, 3).join(", ") : formatBytes(a.bytes))}
                          </span>
                        </button>
                        {!stack && fold && expanded === fold && (
                          <button type="button" className="mt-1 text-xs underline" onClick={() => setExpanded(null)}>
                            Stack {e?.name ?? "these"} again
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          {!shown.length && (pool.length ? <p className="text-sm text-muted">Nothing matches.</p> : shelf === "library" ? <EmptyState icon="image" title="Library is empty" hint="When you add assets, pick the shelf “Library” and they show in every world." /> : <EmptyState icon="image" title="No assets yet" hint="Press Add to bring in files or a whole folder." />)}
        </div>

        {selected && selected.world && (
          <aside aria-label={`Library asset ${selected.name}`} className={`${card} flex w-full flex-col gap-3 lg:sticky lg:top-16 lg:w-96`}>
            {selected.kind === "image" && selected.url && (
              // eslint-disable-next-line @next/next/no-img-element -- signed Storage URLs
              <img src={selected.url} alt={selected.name} className="max-h-64 w-full rounded-md bg-surface-2 object-contain" />
            )}
            <p className="font-semibold">{selected.name}</p>
            <p className="text-sm text-muted">In your Library, from {selected.world}. Copy it here to link it to this world&apos;s lore, maps and blocks.</p>
            {copyToWorld && (
              <button
                type="button"
                className={button}
                onClick={async () => {
                  try {
                    await copyToWorld(selected.id);
                    setShelf("world");
                    setSelectedId(null);
                    router.refresh();
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Couldn't copy");
                  }
                }}
              >
                Copy to this world
              </button>
            )}
          </aside>
        )}
        {selected && !selected.world && (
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

      <section aria-label="Used in" className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold">Used in</h3>
        {a.usedIn?.length ? (
          <ul className="flex flex-col gap-0.5 text-sm">
            {a.usedIn.map((u) => (
              <li key={u.href + u.label}>
                <Link className="underline" href={u.href}>
                  {u.label}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted">Not used yet. Link it to lore below, or make a map from it.</p>
        )}
      </section>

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
            <img loading="lazy" decoding="async" src={(f.token ?? f.asset).thumbUrl ?? ""} alt="" className={`aspect-square w-full rounded-full border border-border object-cover ${faceFirst(f.token ?? f.asset) ? "object-top" : ""}`} />
            <span className="w-full truncate text-xs font-medium">{f.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
