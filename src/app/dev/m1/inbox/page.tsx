import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Inbox } from "@/features/lore/inbox";
import { makeResolver } from "@/features/lore/resolver";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { id, index, S, W, worlds } from "../sample";

export const metadata: Metadata = { title: pageTitle("Inbox preview") };

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} area="home" paletteIndex={index}>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6">
        <Inbox
          worldId={W}
          resolve={makeResolver(W, index)}
          targets={index.map((e) => ({ id: e.id, name: e.name, type: e.type }))}
          sessions={[{ id: S, label: "Salt and Ash · Session 5: Smoke over the mill" }]}
          ideas={[
            { id: "i1", name: "Bell ringer", md: `A bell ringer in @[Duskport](${id(20)}) who rings one extra toll every night. Nobody knows why.`, created_at: "" },
            { id: "i3", name: "Rumours", md: "Something moves under the water at night. Nobody agrees what.", created_at: "", guesses: ["location", "npc", "lore"] },
            { id: "i2", name: "Line", md: "\"The sea gives back what the guild takes.\" – graffiti on the docks", created_at: "", fields: { source: "player", from: "Jo", who: "Dockhands loyal to Quell", ignored: "The guild paints over it and arrests a painter" } },
            { id: "i4", name: "A rival crew of treasure hunters", md: "A rival crew of treasure hunters", created_at: "", fields: { source: "table", parked: "2026-12-01" } },
          ]}
        />
      </main>
    </ShellFrame>
  );
}
