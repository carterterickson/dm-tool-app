import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { PreviewEntry } from "@/features/compendium/homebrew-editors";
import { MonsterWorkshop, type WorkshopTab } from "@/features/compendium/monster-workshop";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { C, index, monsters, W, worlds } from "../../m1/sample";

export const metadata: Metadata = { title: pageTitle("Homebrew workshop preview") };

/** What "Copy and modify" can find in the preview: an SRD goblin, a spell and an item. */
const entries: PreviewEntry[] = [
  { id: "00000000-0000-4000-8000-000000000d01", kind: "creature", name: "Goblin Warrior", data: monsters["goblin-warrior"] as unknown as Record<string, unknown> },
  {
    id: "00000000-0000-4000-8000-000000000d02",
    kind: "spell",
    name: "Ember Lance",
    data: { name: "Ember Lance", level: 2, school: "Evocation", classes: ["Sorcerer", "Wizard"], casting_time: "Action", ritual: false, range: "90 feet", components: ["V", "S", "M"], material: "a sliver of charcoal", duration: "Instantaneous", concentration: false, description: "A lance of embers streaks toward a creature. Make a ranged spell attack; on a hit it takes 3d10 Fire damage.", higher_level: "" },
  },
  {
    id: "00000000-0000-4000-8000-000000000d03",
    kind: "magic_item",
    name: "Lantern of Quiet Stars",
    data: { name: "Lantern of Quiet Stars", category: "Wondrous Item", rarity: "Rare", attunement: true, attunement_by: "", description: "This lantern sheds dim starlight in a 30-foot radius. Creatures in the light can't be heard beyond it." },
  },
];

const TABS: WorkshopTab[] = ["build", "quick", "scale", "spell", "item", "import", "table"];

export default function Page(props: PageProps<"/dev/m3/monsters">) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <Suspense>
      <Preview {...props} />
    </Suspense>
  );
}

async function Preview({ searchParams }: PageProps<"/dev/m3/monsters">) {
  const tab = (await searchParams).tab;
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="workshop" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Homebrew workshop</h1>
        <MonsterWorkshop ai={{ ready: true }} sample={monsters["goblin-warrior"]} entries={entries} start={TABS.find((t) => t === tab) ?? "build"} preview />
      </main>
    </ShellFrame>
  );
}
