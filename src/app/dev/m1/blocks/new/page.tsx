import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BlockFlow } from "@/features/blocks/block-flow";
import { startFromStarter } from "@/features/blocks/start";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { index, W, worlds } from "../../sample";

export const metadata: Metadata = { title: pageTitle("New block preview") };

/** The "New block" flow. Save keeps the block in this tab and returns to the preview shelf. */
export default function Page(props: PageProps<"/dev/m1/blocks/new">) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} area="workshop" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
        <Suspense>
          <Flow {...props} />
        </Suspense>
      </main>
    </ShellFrame>
  );
}

async function Flow({ searchParams }: PageProps<"/dev/m1/blocks/new">) {
  const sp = await searchParams;
  return <BlockFlow key={typeof sp.starter === "string" ? sp.starter : "new"} worldId={W} shelfHref="/dev/m1/blocks" start={startFromStarter(sp.starter)} preview />;
}
