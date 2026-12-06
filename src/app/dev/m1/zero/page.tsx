import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShellFrame } from "@/features/shell/app-shell";
import { ZeroHub } from "@/features/zero/zero-hub";
import { pageTitle } from "@/lib/site";
import { noop } from "../../m5/noop";
import { C, id, index, W, worlds } from "../sample";
import { answers, pcs, sampleCast, sampleGuide } from "./sample";
import { fakeZeroSuggest } from "./fake-ai";

export const metadata: Metadata = { title: pageTitle("Session zero preview") };

const fake = noop as never;

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="prep" paletteIndex={index} back={{ href: "/dev/m1/prep", label: "Prep" }}>
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted">Salt and Ash</p>
          <h1 className="text-2xl font-semibold tracking-tight">Session zero</h1>
        </div>
        <ZeroHub
          worldId={W}
          campaignId={C}
          pitch=""
          guide={sampleGuide}
          pcs={pcs}
          answers={answers}
          cast={sampleCast}
          factions={[{ id: id(30), name: "The Tide Guild" }]}
          actions={{ saveGuide: fake, savePcFields: fake, saveBonds: fake, saveAnswer: fake, saveBuildFields: fake, addBuildEntry: fake }}
          playerGuideHref="/dev/m5/guide"
          suggest={fakeZeroSuggest}
          preview
        />
      </main>
    </ShellFrame>
  );
}
