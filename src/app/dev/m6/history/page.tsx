import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { activity } from "@/features/history/diff";
import { WorldHistory } from "@/features/history/history-views";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { index, W, worlds } from "../../m1/sample";
import { noop } from "../../m5/noop";
import * as s from "./sample";

export const metadata: Metadata = { title: pageTitle("History preview") };

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} area="lore" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">What changed</h1>
        <WorldHistory worldId={W} items={activity(s.activityRows, s.trash, s.since)} trash={s.trash} restore={noop} preview />
      </main>
    </ShellFrame>
  );
}
