import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VersionHistory } from "@/features/history/history-views";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { index, W, worlds } from "../../../m1/sample";
import { noop } from "../../../m5/noop";
import * as s from "../sample";

export const metadata: Metadata = { title: pageTitle("Version history preview") };

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} area="lore" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">History</h1>
        <VersionHistory worldId={W} entityId="preview" current={s.current} versions={s.versions} restore={noop} preview />
      </main>
    </ShellFrame>
  );
}
