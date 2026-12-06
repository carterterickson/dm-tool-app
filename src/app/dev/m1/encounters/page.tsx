import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EncounterList } from "@/features/encounters/encounter-list";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { noop } from "../../m5/noop";
import { encounters, monsters, party } from "../encounter-sample";
import { C, index, W, worlds } from "../sample";

export const metadata: Metadata = { title: pageTitle("Encounters preview") };

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="prep" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Encounters</h1>
        <EncounterList worldId={W} campaignId={C} encounters={encounters} monsters={monsters} party={party} create={noop} />
      </main>
    </ShellFrame>
  );
}
