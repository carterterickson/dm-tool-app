import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { tagCounts } from "@/features/lore/data";
import { LoreList } from "@/features/lore/lore-list";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { index, W, worlds } from "../sample";

export const metadata: Metadata = { title: pageTitle("Lore preview") };

export default function Page({ searchParams }: PageProps<"/dev/m1/lore">) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} area="lore" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 xl:max-w-6xl">
        <Suspense fallback={<p className="text-muted">Loading…</p>}>
          <Preview searchParams={searchParams} />
        </Suspense>
      </main>
    </ShellFrame>
  );
}

async function Preview({
  searchParams,
}: Pick<PageProps<"/dev/m1/lore">, "searchParams">) {
  const sp = await searchParams;
  const type = typeof sp.type === "string" ? sp.type : undefined;
  const tag = typeof sp.tag === "string" ? sp.tag : undefined;
  const all = index.filter((e) => !e.campaign_id);
  const counts: Record<string, number> = {};
  for (const r of all) counts[r.type] = (counts[r.type] ?? 0) + 1;
  return (
    <LoreList
      worldId={W}
      rows={all.filter(
        (r) => (!type || r.type === type) && (!tag || r.tags.includes(tag)),
      )}
      type={type}
      tag={tag}
      tags={tagCounts(all)}
      counts={counts}
      base="/dev/m1/lore"
      known={index}
      preview
    />
  );
}
