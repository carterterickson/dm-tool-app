import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DuplicatesPreview } from "./preview";
import { findDuplicates, type MergeSide } from "@/features/lore/duplicates";
import { MergeForm } from "@/features/lore/merge-form";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { C, id, index, W, worlds } from "../../m1/sample";

export const metadata: Metadata = { title: pageTitle("Duplicates preview") };

const side = (n: number, over: Partial<MergeSide>): MergeSide => ({ id: id(n), name: "", summary: "", status: "alive", aliases: [], tags: [], md: "", dmMd: "", fields: {}, dmFields: {}, ...over });
const a = side(10, { name: "Ysolde Varn", summary: "Harbormaster of Duskport", tags: ["duskport"], md: "Runs the harbor office with a ledger nobody else may touch.", fields: { role: "Harbormaster", home: id(20) } });
const b = side(961, { name: "Ysolde", summary: "Smuggler who pays the Tide Guild", tags: ["guild"], md: "Seen at the marsh dock after dark.", fields: { role: "Smuggler" }, dmFields: { secret: "Burned the mill" } });

async function merge() {
  "use server";
  return { id: a.id };
}

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  const pairs = findDuplicates([
    { id: a.id, name: a.name, type: "npc", aliases: [] },
    { id: b.id, name: b.name, type: "npc", aliases: [] },
    { id: id(30), name: "The Tide Guild", type: "faction", aliases: [] },
    { id: id(962), name: "Tide Guild", type: "faction", aliases: [] },
    { id: id(20), name: "Duskport", type: "location", aliases: [] },
  ]);
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="lore" paletteIndex={index} here={{ pathname: `/w/${W}/lore/duplicates`, search: "" }}>
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Possible duplicates</h1>
        <DuplicatesPreview pairs={pairs} />
        <h2 className="text-xl font-semibold">Merge entries</h2>
        <MergeForm worldId={W} a={a} b={b} labels={{ role: "Role", home: "Home", secret: "Secret" }} names={Object.fromEntries(index.map((e) => [e.id, e.name]))} merge={merge} preview />
      </main>
    </ShellFrame>
  );
}
