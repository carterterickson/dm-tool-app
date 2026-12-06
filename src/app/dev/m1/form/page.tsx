import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EntityForm } from "@/features/lore/entity-form";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { C, id, index, W, worlds } from "../sample";

export const metadata: Metadata = { title: pageTitle("Form preview") };

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} area="lore" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Edit Ysolde Varn</h1>
        <EntityForm
          worldId={W}
          campaigns={[{ id: C, name: "Salt and Ash" }]}
          index={index}
          cancelHref="#"
          entity={{
            id: id(10), type: "npc", name: "Ysolde Varn", summary: "Harbormaster of Duskport. Owes the Tide Guild.", status: "alive",
            aliases: ["The Grey Lady"], tags: ["duskport"], parent_id: id(20), campaign_id: null, visibility: "dm",
            md: `Runs the harbor office above @[The Drowned Eel](${id(21)}).`, dmMd: "Paid Marrow to vanish.",
            fields: { role: "Harbormaster", want: "Keep the guild's books hidden", secret: "She set the fire." },
          }}
        />
      </main>
    </ShellFrame>
  );
}
