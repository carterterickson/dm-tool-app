"use client";

import { useState, type ReactNode } from "react";
import { FilterSelect } from "@/components/ui/filter-select";
import { input } from "@/components/ui/styles";
import type { JournalPrivacy } from "@/lib/supabase/types-players";

export type JournalItem = {
  id: string;
  privacy: JournalPrivacy;
  /** Title, body and author name: what search matches, case-blind. */
  text: string;
  at: string;
  node: ReactNode;
};

const WHO: { value: "" | JournalPrivacy; label: string }[] = [
  { value: "", label: "Anyone can see" },
  { value: "private", label: "Only me" },
  { value: "dm", label: "Me and the DM" },
  { value: "party", label: "The whole party" },
];

/** Tools appear once there are enough entries to need them. */
const TOOLS_FROM = 4;

/** Journal entries with search, a "who can see it" filter and newest/oldest order (player feedback, Dec 6). */
export function JournalList({ items }: { items: JournalItem[] }) {
  const [q, setQ] = useState("");
  const [who, setWho] = useState<"" | JournalPrivacy>("");
  const [order, setOrder] = useState<"new" | "old">("new");
  const needle = q.trim().toLowerCase();
  const shown = items
    .filter((i) => (!who || i.privacy === who) && (!needle || i.text.toLowerCase().includes(needle)))
    .sort((a, b) => (order === "new" ? b.at.localeCompare(a.at) : a.at.localeCompare(b.at)));
  const count = (p: "" | JournalPrivacy) => (p ? items.filter((i) => i.privacy === p).length : items.length);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {items.length >= TOOLS_FROM && (
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem_10rem]">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your journal" aria-label="Search the journal" className={input} />
          <FilterSelect label="Who can see it" hideLabel value={who} onChange={(v) => setWho(v as "" | JournalPrivacy)} groups={[{ options: WHO.map((w) => ({ value: w.value, label: w.label, count: count(w.value) })) }]} />
          <FilterSelect label="Order" hideLabel value={order} onChange={(v) => setOrder(v as "new" | "old")} groups={[{ options: [{ value: "new", label: "Newest first" }, { value: "old", label: "Oldest first" }] }]} />
        </div>
      )}
      {items.length === 0 && <p className="text-sm text-muted">No entries yet.</p>}
      {items.length > 0 && shown.length === 0 && <p className="text-sm text-muted">No entries match.</p>}
      <ul className="grid gap-3 xl:grid-cols-2">
        {shown.map((i) => (
          <li key={i.id} className="flex">
            {i.node}
          </li>
        ))}
      </ul>
    </div>
  );
}
