import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { encounters } from "../encounter-sample";
import { C, index, W, worlds } from "../sample";
import { EncounterPreview } from "./preview";

export const metadata: Metadata = { title: pageTitle("Encounter preview") };

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="prep" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pt-6">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted">Salt and Ash · Encounters</p>
          <h1 className="text-2xl font-semibold tracking-tight">{encounters[0].name}</h1>
          <p className="text-sm text-muted">{encounters[0].summary}</p>
        </div>
        <EncounterPreview />
      </main>
    </ShellFrame>
  );
}
