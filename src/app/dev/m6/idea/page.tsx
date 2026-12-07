import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ENTITIES } from "@/features/sample/content";
import { ShellFrame } from "@/features/shell/app-shell";
import { BuddyFlow } from "@/features/worldbuilding/buddy-flow";
import { pageTitle } from "@/lib/site";
import { index, W, worlds } from "../../m1/sample";

export const metadata: Metadata = { title: pageTitle("Worldbuild buddy preview") };

/** The buddy against the real Saltmarch sample world's entries (no database; AI gives sample options). */
export default function Page(props: PageProps<"/dev/m6/idea">) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} area="workshop" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6">
        <Suspense>
          <Flow {...props} />
        </Suspense>
      </main>
    </ShellFrame>
  );
}

async function Flow({ searchParams }: PageProps<"/dev/m6/idea">) {
  const sp = await searchParams;
  const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  const saltmarch = ENTITIES.filter((e) => e.type !== "inbox").map((e) => ({ id: e.ref, name: e.name, type: e.type, aliases: e.aliases ?? [], summary: e.summary ?? "" }));
  const rules = [
    { id: "rule-tech", name: "No gunpowder", summary: "Sails, crossbows and lanterns. No gunpowder anywhere on the coast.", status: "confirmed", fields: { topic: "tech" } },
    { id: "rule-magic", name: "Tidecraft costs memories", summary: "Tidecraft costs a memory of the sea.", status: "confirmed", fields: { topic: "magic" } },
  ];
  return (
    <BuddyFlow
      worldId={W}
      base="/dev/m6"
      worldBase={`/w/${W}`}
      index={saltmarch}
      rules={rules}
      start={{ type: str(sp.type), prompt: str(sp.prompt), about: str(sp.about), mode: sp.mode === "write" ? "write" : "type" }}
      ai={{ ready: false, why: "AI is off in this preview." }}
      preview
    />
  );
}
