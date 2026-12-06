"use client";

import { useState, type ReactNode } from "react";
import { button, buttonQuiet, input, label } from "@/components/ui/styles";
import { listLines } from "./zero";

/** Remove one line from a newline list. */
export const withoutLine = (list: string | undefined, line: string) => listLines(list).filter((l) => l !== line).join("\n");
/** Add one line to a newline list, once. */
export const withLine = (list: string | undefined, line: string) => [...listLines(list), line.trim()].filter((l, i, all) => l && all.indexOf(l) === i).join("\n");

/**
 * One box to type an item, Add (or Enter) puts it in the list below, and each item can be removed.
 * Carter's review #239: typing one item per line in a big box was unclear.
 */
export function ListEntry({ name, hint, value, pending, onChange }: { name: string; hint: string; value: string | undefined; pending: boolean; onChange: (next: string) => void }) {
  const [text, setText] = useState("");
  const items = listLines(value);
  const add = () => {
    if (!text.trim()) return;
    onChange(withLine(value, text));
    setText("");
  };
  return (
    <div className="flex flex-col gap-2">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label className="sr-only" htmlFor={`new-${name}`}>
          New {name.toLowerCase()}
        </label>
        <input id={`new-${name}`} className={`${input} min-w-0 flex-1`} maxLength={400} value={text} placeholder={hint} onChange={(e) => setText(e.target.value)} />
        <button className={`${button} shrink-0`} disabled={pending || !text.trim()}>
          Add
        </button>
      </form>
      <ItemList name={name} items={items} pending={pending} onRemove={(l) => onChange(withoutLine(value, l))} render={(l) => l} />
    </div>
  );
}

/** The players' favorite stories, one small card at a time: whose, what, and what they love about it. */
export function FavoritesEntry({ value, players, pending, onChange }: { value: string | undefined; players: string[]; pending: boolean; onChange: (next: string) => void }) {
  const [who, setWho] = useState("");
  const [what, setWhat] = useState("");
  const [love, setLove] = useState("");
  const items = listLines(value);
  const add = () => {
    if (!what.trim()) return;
    onChange(withLine(value, [who.trim() || "Someone", what.trim(), love.trim()].filter(Boolean).join(" · ")));
    setWhat("");
    setLove("");
  };
  return (
    <div className="flex flex-col gap-2">
      <form
        aria-label="Add a favorite"
        className="flex flex-col gap-2 rounded-lg border border-border bg-surface-2 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
          <label className={label}>
            Whose favorite
            <input className={input} list="fav-players" maxLength={80} value={who} placeholder="Jo" onChange={(e) => setWho(e.target.value)} />
            <datalist id="fav-players">
              {players.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </label>
          <label className={label}>
            What it is
            <input className={input} maxLength={120} value={what} placeholder="A book, show, film or game, e.g. The Witcher" onChange={(e) => setWhat(e.target.value)} />
          </label>
        </div>
        <label className={label}>
          What they love about it
          <input className={input} maxLength={200} value={love} placeholder="Hard choices with no clean answer" onChange={(e) => setLove(e.target.value)} />
        </label>
        <button className={`${button} self-start`} disabled={pending || !what.trim()}>
          Add favorite
        </button>
      </form>
      <ItemList
        name="Favorites"
        items={items}
        pending={pending}
        onRemove={(l) => onChange(withoutLine(value, l))}
        render={(l) => {
          const [w, t, why] = l.split(" · ");
          return t ? (
            <>
              <span className="font-medium">{t}</span> <span className="text-muted">· {w}</span>
              {why && <span className="block text-xs text-muted">{why}</span>}
            </>
          ) : (
            l
          );
        }}
      />
    </div>
  );
}

function ItemList({ name, items, pending, onRemove, render }: { name: string; items: string[]; pending: boolean; onRemove: (line: string) => void; render: (line: string) => ReactNode }) {
  if (items.length === 0) return <p className="text-xs text-muted">Nothing added yet.</p>;
  return (
    <ul aria-label={name} className="flex flex-col gap-1">
      {items.map((l) => (
        <li key={l} className="flex items-start justify-between gap-2 rounded-md border border-border bg-surface px-3 py-1.5 text-sm">
          <span className="min-w-0">{render(l)}</span>
          <button type="button" className={`${buttonQuiet} min-h-8 shrink-0 px-2 text-xs sm:min-h-7`} disabled={pending} aria-label={`Remove ${l}`} onClick={() => onRemove(l)}>
            Remove
          </button>
        </li>
      ))}
    </ul>
  );
}
