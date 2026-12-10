"use client";

import { useSyncExternalStore } from "react";
import { ADD_GROUPS, ADD_KINDS, article, filterGroups, GROUP_ORDER, guessKinds, menuKinds, mentionedEntries, textRole, type AddGroup, type AddKind } from "./catalog";
import { KIND_ICONS } from "./kind-icons";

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

export function KindTile({ kind, small = false }: { kind: Pick<AddKind, "badge" | "tone"> & { key?: string }; small?: boolean }) {
  const icon = kind.key ? KIND_ICONS[kind.key] : undefined;
  return (
    <span
      aria-hidden
      style={{ color: `var(--type-${kind.tone})`, backgroundColor: `var(--type-${kind.tone}-soft)` }}
      className={`grid shrink-0 place-items-center font-semibold ${small ? "size-5 rounded text-[9px]" : "size-8 rounded-lg text-[11px]"}`}
    >
      {icon ? <svg viewBox="0 0 512 512" className={small ? "size-3.5" : "size-5"} dangerouslySetInnerHTML={{ __html: icon }} /> : kind.badge}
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

/** Every kind in the order arrow keys walk them: guesses first, then the matches or the open group's list. */
export function orderedKinds(q: string, index: Lookup[] = [], group: string | null = null): AddKind[] {
  const r = readQuery(q, index);
  return [...r.guesses, ...listed(r, group)];
}

/** What shows under the group buttons: every match while searching, else the open group's menu. */
function listed(r: ReturnType<typeof readQuery>, group: string | null): AddKind[] {
  if (r.filter) return order(r.groups).flatMap((g) => g.kinds);
  const g = ADD_GROUPS.find((x) => x.key === group);
  return g ? menuKinds(g) : [];
}

function order(groups: AddGroup[]) {
  return GROUP_ORDER.map((k) => groups.find((g) => g.key === k)).filter(Boolean) as AddGroup[];
}

/**
 * The Add menu (first-time review, choice 9 A, with Carter's notes): eight group buttons, words
 * centred; the clicked group's kinds list underneath in two columns, in the group's colour, each
 * with its icon. Typing searches every kind, including the ones made from a parent page; text
 * that matches no type is read as a name or a description, with a best guess of what it is.
 */
export function AddPicker({
  q,
  active,
  onPick,
  onHover,
  index = [],
  group,
  onGroup,
}: {
  q: string;
  active: number;
  onPick: (k: AddKind, extra: AddExtra) => void;
  onHover?: (i: number) => void;
  index?: Lookup[];
  /** The open group (its kinds list under the buttons). */
  group: string | null;
  onGroup: (key: string | null) => void;
}) {
  const r = readQuery(q, index);
  const recent = useRecent();
  const ordered = orderedKinds(q, index, group);
  const hint = ordered[active];
  const pick = (k: AddKind) => onPick(k, r.extra);
  const names = index.filter((e) => r.extra.links?.includes(e.id)).map((e) => e.name);
  const rows = listed(r, group);
  const open = ADD_GROUPS.find((g) => g.key === group);

  const row = (k: AddKind) => {
    const i = ordered.indexOf(k, r.guesses.length);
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
        style={{ backgroundColor: `var(--type-${k.tone}-soft)` }}
        className={`flex min-h-11 w-full items-center gap-2.5 rounded-md px-2 text-left text-sm sm:min-h-10 ${i === active ? "font-semibold outline-2 -outline-offset-2 outline-accent" : "hover:brightness-95"}`}
      >
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-md bg-surface" style={{ color: `var(--type-${k.tone})` }}>
          {KIND_ICONS[k.key] ? <svg viewBox="0 0 512 512" className="size-[18px]" dangerouslySetInnerHTML={{ __html: KIND_ICONS[k.key] }} /> : <span className="text-[10px] font-semibold">{k.badge}</span>}
        </span>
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

      {!r.filter && (
        <div role="group" aria-label="Groups" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {order(ADD_GROUPS).map((g) => {
            const on = g.key === group;
            return (
              <button
                key={g.key}
                type="button"
                aria-expanded={on}
                aria-controls="add-kinds"
                onClick={() => onGroup(on ? null : g.key)}
                style={on ? { backgroundColor: `var(--type-${g.tone}-soft)`, borderColor: `var(--type-${g.tone})` } : undefined}
                className={`flex min-h-12 items-center justify-center rounded-lg border px-2 text-center text-sm leading-tight font-semibold ${on ? "" : "border-border bg-surface hover:bg-surface-2"}`}
              >
                <span className="flex items-center justify-center gap-2">
                  <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: `var(--type-${g.tone})` }} />
                  {g.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {rows.length > 0 ? (
        <div id="add-kinds" role="listbox" aria-label={r.filter ? "Matching things you can add" : `${open?.label ?? ""}: things you can add`} className="grid gap-1.5 sm:grid-cols-2">
          {rows.map(row)}
        </div>
      ) : (
        !r.filter && !r.guesses.length && <p id="add-kinds" className="text-sm text-muted">Pick a group, or type what you want to add.</p>
      )}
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
