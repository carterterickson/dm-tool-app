import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { BlockCard } from "@/features/blocks/catalog";
import { BlocksShelf } from "@/features/blocks/blocks-shelf";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { index, W, worlds } from "../sample";

export const metadata: Metadata = { title: pageTitle("Blocks preview") };

const sample: BlockCard[] = [
  { id: "00000000-0000-4000-8000-0000000000b1", name: "Squeeze Old Pell", summary: "Pell saw who rowed out to the rock the night the lamp went dark.", type: "talk", variant: "interrogate", job: "reveal", source: "world" },
  { id: "00000000-0000-4000-8000-0000000000b2", name: "Ghouls rise in the nave", summary: "Pale hands break the water between the pews.", type: "fight", variant: "ambush", job: "showdown", source: "world" },
  { id: "00000000-0000-4000-8000-0000000000b3", name: "Dinner at the manor", summary: "Lord Fenmoor invites the party to dinner.", type: "talk", variant: "", job: "", source: "session" },
];

/** Blocks shelf with sample blocks. Blocks made in the preview flow show here too (this tab only). */
export default function Page(props: PageProps<"/dev/m1/blocks">) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} area="workshop" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
        <Suspense>
          <Shelf {...props} />
        </Suspense>
      </main>
    </ShellFrame>
  );
}

async function Shelf({ searchParams }: PageProps<"/dev/m1/blocks">) {
  const sp = await searchParams;
  const saved = typeof sp.saved === "string" ? sp.saved : undefined;
  return <BlocksShelf key={saved ?? ""} blocks={sample} newHref="/dev/m1/blocks/new" saved={saved} preview />;
}
