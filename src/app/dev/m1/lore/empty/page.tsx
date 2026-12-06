import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LoreList } from "@/features/lore/lore-list";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { index, W, worlds } from "../../sample";

export const metadata: Metadata = { title: pageTitle("Empty lore preview") };

/** A brand-new world's lore page (T-14.05.02). */
export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} area="lore" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 xl:max-w-6xl">
        <LoreList worldId={W} rows={[]} tags={[]} counts={{}} />
      </main>
    </ShellFrame>
  );
}
