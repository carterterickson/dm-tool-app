import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { RelationGraph } from "@/features/lore/relation-graph";
import { addRelationship, removeRelationship } from "@/features/lore/relationship-actions";
import { relationRows, tableRelations } from "@/features/lore/relations-data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Relationships") };

type Props = PageProps<"/w/[worldId]/lore/graph">;

export default function GraphPage(props: Props) {
  return (
    <main className="flex w-full max-w-5xl flex-col gap-4 px-4 sm:px-8 py-6">
      <Suspense fallback={<p className="text-muted">Drawing the web…</p>}>
        <Body {...props} />
      </Suspense>
    </main>
  );
}

async function Body({ params, searchParams }: Props) {
  await connection();
  const { worldId } = await params;
  const focus = (await searchParams).focus;
  const [rows, links] = await Promise.all([relationRows(worldId), tableRelations(worldId)]);
  return (
    <>
      <div>
        <Link href={`/w/${worldId}/lore`} className="text-sm text-muted hover:underline">
          Lore
        </Link>
        <h1 data-page-title className="text-2xl font-semibold tracking-tight">Relationships</h1>
        <p className="text-sm text-muted">Who is tied to whom: family, rivals, debts, factions. Tap a dot or pick a name to see its ties.</p>
      </div>
      <RelationGraph
        worldId={worldId}
        rows={rows}
        links={links}
        onAdd={addRelationship}
        onRemove={removeRelationship}
        focus={typeof focus === "string" ? focus : undefined}
      />
    </>
  );
}
