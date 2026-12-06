import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { listEntities } from "@/features/lore/data";
import { portraitUrls } from "@/features/print/data";
import { PrintPage, readKind } from "@/features/print/print-page";
import { getWorld, requireUser } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Print") };

type Props = PageProps<"/w/[worldId]/print">;

export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Print {...props} />
    </Suspense>
  );
}

async function Print({ params, searchParams }: Props) {
  const { worldId } = await params;
  const sp = await searchParams;
  const world = await getWorld(worldId);
  if (!world) notFound();
  const kind = readKind(sp.kind);
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const spellNames = str(sp.spells);
  const names = spellNames
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 40);
  const rows =
    kind === "spells"
      ? []
      : (await listEntities(worldId, { types: ["npc", "pc", "item"] })).map((r) => ({
          id: r.id,
          name: r.name,
          type: r.type,
          summary: r.summary,
          fields: Object.fromEntries(Object.entries((r.fields ?? {}) as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string")),
        }));
  if (kind === "tents" || kind === "initiative") {
    const faces = await portraitUrls(worldId, rows.filter((r) => r.type !== "item").map((r) => r.id)).catch(() => ({}) as Record<string, string>);
    for (const r of rows) if (faces[r.id]) Object.assign(r, { image: faces[r.id] });
  }
  let spells: { id: string; name: string; summary: string; data: unknown }[] = [];
  if (kind === "spells" && names.length) {
    const { supabase } = await requireUser();
    const { data, error } = await supabase
      .from("compendium_entries")
      .select("id, name, summary, data")
      .eq("kind", "spell")
      .or(names.map((n) => `name.ilike.${n.replace(/[,()*%]/g, "")}`).join(","))
      .limit(60);
    if (error) throw new Error(error.message);
    const order = names.map((n) => n.toLowerCase());
    spells = (data ?? []).sort((a, b) => order.indexOf(a.name.toLowerCase()) - order.indexOf(b.name.toLowerCase()));
  }
  return (
    <PrintPage
      base={`/w/${worldId}/print`}
      backHref={`/w/${worldId}/build`}
      kind={kind}
      rows={rows}
      ids={str(sp.ids).split(",").filter(Boolean)}
      spellNames={spellNames}
      spells={spells}
    />
  );
}
