import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SceneList } from "@/features/scenes/scene-cards";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { C, index, W, worlds } from "../sample";
import { sampleScenes } from "./sample";

export const metadata: Metadata = { title: pageTitle("Scenes preview") };

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="prep" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Scenes</h1>
        <SceneList worldId={W} campaignId={C} scenes={sampleScenes} index={index} preview />
      </main>
    </ShellFrame>
  );
}
