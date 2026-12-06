"use client";

import { useSyncExternalStore } from "react";
import { ADD_GROUPS, ADD_KINDS, article, filterGroups, guessKinds, mentionedEntries, SHELF_COLUMNS, textRole, type AddGroup, type AddKind } from "./catalog";

const RECENT_KEY = "dmtool:recent-adds";

/** Remember what was just picked, newest first, so Recent leads with it next time. */
export function rememberPick(key: string) {
  try {
    const prev = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as string[];
    localStorage.setItem(RECENT_KEY, JSON.stringify([key, ...prev.filter((k) => k !== key)].slice(0, 4)));
  } catch {}
}

const noSubscribe = () => () => {};
function readRecent() {
  try {
    return localStorage.getItem(RECENT_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function useRecent(): AddKind[] {
  const raw = useSyncExternalStore(noSubscribe, readRecent, () => "[]");
  let keys: string[] = [];
  try {
    keys = JSON.parse(raw);
  } catch {}
  const list = (keys.length ? keys : ["npc", "scene", "location", "secret"]).map((k) => ADD_KINDS.find((x) => x.key === k)).filter(Boolean) as AddKind[];
  return list.slice(0, 4);
}

export function KindTile({ kind, small = false }: { kind: Pick<AddKind, "badge" | "tone">; small?: boolean }) {
  return (
    <span
      aria-hidden
      style={{ color: `var(--type-${kind.tone})`, backgroundColor: `var(--type-${kind.tone}-soft)` }}
      className={`grid shrink-0 place-items-center font-semibold ${small ? "size-5 rounded text-[9px]" : "size-8 rounded-lg text-[11px]"}`}
    >
      {kind.badge}
    </span>
  );
}

/** What the search box adds to the new entry when it isn't a type filter. */
export type AddExtra = { name?: string; summary?: string; links?: string[] };

type Lookup = { id: string; name: string; type?: string; aliases?: string[] };

/** How the search box reads: a type filter, or a name or description to carry into the flow. */
export function readQuery(q: string, index: Lookup[] = []) {
  const t = q.trim();
  const filtered = t ? filterGroups(t) : ADD_GROUPS;
  if (!t || filtered.length) return { filter: t, groups: filtered, guesses: [] as AddKind[], extra: {} as AddExtra };
  const role = textRole(t);
  const links = role === "summary" ? mentionedEntries(t, index).map((e) => e.id) : [];
  return { filter: "", groups: ADD_GROUPS, guesses: guessKinds(t), extra: (role === "name" ? { name: t } : { summary: t, links }) as AddExtra };
}

/** Every kind in the order arrow keys walk them: guesses first, then the shelf column by column. */
export function orderedKinds(q: string, index: Lookup[] = []): AddKind[] {
  const r = readQuery(q, index);
  return [...r.guesses, ...shelfOrder(r.groups).flatMap((g) => g.kinds)];
}

function shelfOrder(groups: AddGroup[]) {
  return SHELF_COLUMNS.flat().map((k) => groups.find((g) => g.key === k)).filter(Boolean) as AddGroup[];
}

/**
 * Picker A: every addable thing on one shelf. On a laptop all 9 groups fit on one screen in
 * four columns; a phone gets a category grid on top that jumps to each group. Text that
 * matches no type is read as a name or a description, with a best guess of what it is.
 */
export function AddPicker({
  q,
  active,
  onPick,
  onHover,
  index = [],
}: {
  q: string;
  active: number;
  onPick: (k: AddKind, extra: AddExtra) => void;
  onHover?: (i: number) => void;
  index?: Lookup[];
}) {
  const r = readQuery(q, index);
  const recent = useRecent();
  const ordered = orderedKinds(q, index);
  const at = (k: AddKind, from = 0) => ordered.indexOf(k, from);
  const hint = ordered[active];
  const groups = shelfOrder(r.groups);
  const columns = SHELF_COLUMNS.map((col) => groups.filter((g) => col.includes(g.key))).filter((c) => c.length);
  const pick = (k: AddKind) => onPick(k, r.extra);
  const names = index.filter((e) => r.extra.links?.includes(e.id)).map((e) => e.name);

  const row = (k: AddKind) => {
    const i = at(k, r.guesses.length);
    return (
      <button
        key={k.key}
        type="button"
        role="option"
        aria-selected={i === active}
        aria-describedby="add-hint"
        title={k.blurb}
        data-kind={k.key}
        onClick={() => pick(k)}
        onMouseEnter={() => onHover?.(i)}
        className={`flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left text-sm sm:min-h-[1.75rem] ${i === active ? "bg-accent-soft font-semibold" : "hover:bg-surface-2"}`}
      >
        <KindTile kind={k} small />
        <span className="truncate">{k.label}</span>
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      {r.guesses.length > 0 && (
        <div className="flex flex-col gap-2 rounded-lg border border-accent bg-accent-soft p-3" role="group" aria-label="Best guess">
          <p className="text-sm">
            {r.extra.name ? (
              <>
                Add <b>“{r.extra.name}”</b> as…
              </>
            ) : (
              <>
                Looks like {article(r.guesses[0].label)} <b>{r.guesses[0].label}</b>
                {names.length > 0 && <span className="text-muted"> · linked to {names.join(", ")}</span>}. Your words become its one line.
              </>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {r.guesses.map((k, i) => (
              <button
                key={k.key}
                type="button"
                role="option"
                aria-selected={i === active}
                data-kind={k.key}
                onClick={() => pick(k)}
                onMouseEnter={() => onHover?.(i)}
                className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm sm:min-h-9 ${i === 0 ? "border-accent bg-accent text-accent-text font-semibold" : "border-border bg-surface"} ${i === active ? "outline-2 outline-offset-2 outline-accent" : ""}`}
              >
                <KindTile kind={k} small />
                {k.label}
              </button>
            ))}
            <span className="self-center text-xs text-muted">or pick anything below</span>
          </div>
        </div>
      )}

      {!q.trim() && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm text-muted">Recent:</span>
          {recent.map((k) => (
            <button key={k.key} type="button" onClick={() => pick(k)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-sm hover:bg-surface-2 sm:min-h-8">
              <KindTile kind={k} small />
              {k.label}
            </button>
          ))}
        </div>
      )}

      {/* Phone: every category at a glance, each jumping to its group. */}
      {!r.filter && (
        <nav aria-label="Categories" className="grid grid-cols-2 gap-1.5 sm:hidden">
          {groups.map((g) => (
            <a key={g.key} href={`#add-g-${g.key}`} onClick={(e) => { e.preventDefault(); document.getElementById(`add-g-${g.key}`)?.scrollIntoView({ block: "start", behavior: "smooth" }); }} className="flex min-h-11 sm:min-h-9 items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-sm font-medium">
              <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: `var(--type-${g.tone})` }} />
              <span className="min-w-0 flex-1 leading-tight">{g.label}</span>
              <span className="text-xs text-muted">{g.kinds.length}</span>
            </a>
          ))}
        </nav>
      )}

      <div role="listbox" aria-label="Things you can add" className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
        {columns.map((col, ci) => (
          <div key={ci} className="flex flex-col gap-3">
            {col.map((g) => (
              <div key={g.key} role="group" aria-labelledby={`add-g-${g.key}`} className="flex scroll-mt-3 flex-col">
                <h3 id={`add-g-${g.key}`} className="mb-0.5 flex scroll-mt-3 items-center gap-1.5 px-2 text-[11px] font-semibold tracking-[0.08em] uppercase" style={{ color: `var(--type-${g.tone})` }}>
                  <span aria-hidden className="size-2 rounded-full bg-current" />
                  {g.label}
                </h3>
                {g.kinds.map(row)}
              </div>
            ))}
          </div>
        ))}
      </div>
      <p id="add-hint" aria-live="polite" className="min-h-5 border-t border-border pt-2 text-sm text-muted max-sm:hidden">
        {hint ? (
          <>
            <b className="text-text">{hint.label}</b>: {hint.blurb}
          </>
        ) : (
          "Point at anything to see what it's for."
        )}
      </p>
    </div>
  );
}
