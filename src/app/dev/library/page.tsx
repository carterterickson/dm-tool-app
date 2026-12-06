import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { readFilters } from "@/features/library/browse";
import type { BrowseRow } from "@/features/library/data";
import { LibraryBrowse } from "@/features/library/library-browse";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Library preview") };

const SRC = [
  {
    id: "00000000-0000-4000-8000-000000000b01",
    title: "System Reference Document 5.2.1",
    kind: "srd",
  },
  {
    id: "00000000-0000-4000-8000-000000000b02",
    title: "Homebrew Bestiary",
    kind: "homebrew",
  },
];

const ROWS: BrowseRow[] = [
  {
    id: "00000000-0000-4000-8000-000000000c01",
    kind: "creature",
    name: "Ash Wight",
    summary: "Medium Undead, Neutral Evil",
    cr: 3,
    level: null,
    rarity: null,
    source: "Homebrew Bestiary",
    sourceKind: "homebrew",
  },
  {
    id: "00000000-0000-4000-8000-000000000c02",
    kind: "creature",
    name: "Brine Hag",
    summary: "Medium Fey, Chaotic Evil",
    cr: 5,
    level: null,
    rarity: null,
    source: "Homebrew Bestiary",
    sourceKind: "homebrew",
  },
  {
    id: "00000000-0000-4000-8000-000000000c03",
    kind: "spell",
    name: "Ember Lance",
    summary: "Level 2 Evocation (Sorcerer, Wizard)",
    cr: null,
    level: 2,
    rarity: null,
    source: "Homebrew Bestiary",
    sourceKind: "homebrew",
  },
  {
    id: "00000000-0000-4000-8000-000000000c04",
    kind: "magic_item",
    name: "Lantern of Quiet Stars",
    summary: "Wondrous Item, rare",
    cr: null,
    level: null,
    rarity: "rare",
    source: "Homebrew Bestiary",
    sourceKind: "homebrew",
  },
  {
    id: "00000000-0000-4000-8000-000000000c05",
    kind: "rule",
    name: "Hiding in Fog",
    summary: "Rules glossary",
    cr: null,
    level: null,
    rarity: null,
    source: "Homebrew Bestiary",
    sourceKind: "homebrew",
  },
];

/** The Library browse view with homebrew rows, for screenshots and e2e (T-12.11). */
export default function Page({ searchParams }: PageProps<"/dev/library">) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted">Loading…</p>}>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({
  searchParams,
}: Pick<PageProps<"/dev/library">, "searchParams">) {
  const f = readFilters(await searchParams);
  const rows = ROWS.filter((r) => !f.kind || r.kind === f.kind);
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <h1 className="text-2xl font-semibold tracking-tight">Library</h1>
      <LibraryBrowse
        f={f}
        rows={rows}
        total={rows.length * 30}
        sources={SRC}
        searchOnly={false}
        base="/dev/library"
      />
    </main>
  );
}
