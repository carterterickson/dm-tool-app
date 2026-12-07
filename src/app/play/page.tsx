import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { card } from "@/components/ui/styles";
import { myTables } from "@/features/players/data";
import { requireUser } from "@/features/worlds/data";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Your tables") };

export default function PlayPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Your tables</h1>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <Tables />
      </Suspense>
      <Suspense>
        <OwnWorlds />
      </Suspense>
    </main>
  );
}

async function Tables() {
  const tables = await myTables();
  if (tables.length === 0) return <p className="text-muted">You haven&apos;t joined a campaign yet. Open the invite link your DM sent you.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {tables.map((t) => (
        <li key={t.id}>
          <Link href={`/play/${t.id}`} className={`${card} flex flex-col hover:border-accent`}>
            <span className="font-semibold">{t.name}</span>
            <span className="text-sm text-muted">{t.worldName}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Only people who DM a world of their own get the way back to it; players see just their tables. */
async function OwnWorlds() {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("worlds").select("id").eq("owner_id", user.id).limit(1);
  if (!data?.length) return null;
  return (
    <Link href="/worlds" className="text-sm text-muted underline">
      Your own worlds (as DM)
    </Link>
  );
}
