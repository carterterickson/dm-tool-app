import type { Metadata } from "next";
import { entriesById } from "@/features/compendium/data";
import { MonsterWorkshop, type WorkshopTab } from "@/features/compendium/monster-workshop";
import { featureReady } from "@/features/ai/client";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Homebrew workshop") };

const TABS: WorkshopTab[] = ["build", "ai", "quick", "scale", "spell", "item", "import", "table"];
const TAB_FOR = { creature: "build", spell: "spell", magic_item: "item" } as const;

export default function Page(props: PageProps<"/library/monsters">) {
  return (
    <Workshop {...props} />
  );
}

async function Workshop({ searchParams }: PageProps<"/library/monsters">) {
  const sp = await searchParams;
  const from = typeof sp.from === "string" && /^[0-9a-f-]{36}$/.test(sp.from) ? sp.from : null;
  const [copiedEntry, ai] = await Promise.all([
    from ? entriesById([from]).then((m) => m.get(from) ?? null) : Promise.resolve(null),
    featureReady("monster"),
  ]);
  const k = copiedEntry?.kind;
  const copied = copiedEntry?.data && (k === "creature" || k === "spell" || k === "magic_item") ? { kind: k, data: copiedEntry.data } : null;
  const tab = copied ? TAB_FOR[copied.kind] : TABS.find((t) => t === sp.tab) ?? "build";
  return (
    <>
      <main className="flex w-full max-w-5xl flex-col gap-4 px-4 sm:px-8 py-6">
        {/* Keyed so a link to another tab (the + menu, Copy and modify) resets the workshop even on this page. */}
        <MonsterWorkshop key={`${tab}:${from ?? ""}`} start={tab} copied={copied} ai={ai} />
      </main>
    </>
  );
}
