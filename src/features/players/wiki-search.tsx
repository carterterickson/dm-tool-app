"use client";

import Link from "next/link";
import { useState } from "react";
import { input } from "@/components/ui/styles";
import { TypeBadge } from "@/features/lore/mention-textarea";
import { matchNotes } from "./portal";
import { playHref, wikiHref } from "./wiki";

type Row = {
  id: string;
  name: string;
  type: string;
  summary: string;
  aliases: string[];
};

/** Instant filter over the rows the server already sent (never more than the player may see). */
export function WikiSearch({
  campaignId,
  rows,
  notes,
  placeholder,
}: {
  campaignId: string;
  rows: Row[];
  /** Also search the player's own journal notes. */ notes?: {
    id: string;
    title: string;
    body: string;
  }[];
  placeholder?: string;
}) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const hits = needle
    ? rows
        .filter((r) =>
          [r.name, r.summary, ...r.aliases].some((s) =>
            s.toLowerCase().includes(needle),
          ),
        )
        .slice(0, 12)
    : [];
  const noteHits = notes ? matchNotes(notes, needle) : [];
  return (
    <div className="flex flex-col gap-2">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={
          placeholder ??
          (notes ? "Search your notes and what you know" : "Search what you know")
        }
        aria-label="Search the wiki"
        className={input}
      />
      {needle && (
        <ul
          aria-label="Search results"
          className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface"
        >
          {hits.length + noteHits.length === 0 && (
            <li className="px-3 py-2 text-sm text-muted">Nothing found.</li>
          )}
          {hits.map((r) => (
            <li key={r.id}>
              <Link
                href={wikiHref(campaignId, r.id)}
                className="flex min-h-11 items-center gap-2 px-3 py-2 hover:bg-surface-2"
              >
                <TypeBadge type={r.type} />
                <span className="font-medium">{r.name}</span>
                <span className="truncate text-sm text-muted">{r.summary}</span>
              </Link>
            </li>
          ))}
          {noteHits.map((n) => (
            <li key={n.id}>
              <Link
                href={playHref(campaignId, "/journal")}
                className="flex min-h-11 items-center gap-2 px-3 py-2 hover:bg-surface-2"
              >
                <span className="rounded bg-surface-2 px-1.5 text-xs text-muted">
                  Note
                </span>
                <span className="font-medium">
                  {n.title || "Untitled note"}
                </span>
                <span className="truncate text-sm text-muted">{n.body}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
