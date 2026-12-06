import type { Metadata } from "next";
import { Suspense } from "react";
import { makeResolver } from "@/features/lore/resolver";
import { SessionLog, SessionTabs } from "@/features/memory/views";
import { pageTitle } from "@/lib/site";
import { Frame, Head } from "../frame";
import { appearances, events, goblinFight, index, S, W } from "../sample";

export const metadata: Metadata = { title: pageTitle("Log preview") };

export default function Page(props: PageProps<"/dev/m2/log">) {
  return (
    <Suspense>
      <Body {...props} />
    </Suspense>
  );
}

async function Body({ searchParams }: PageProps<"/dev/m2/log">) {
  const sp = await searchParams;
  const byId = new Map(index.map((e) => [e.id, e]));
  return (
    <Frame wide>
      <Head title="Log · Session 5: Smoke over the mill" sub="2026-11-28 · 4th of Frostfall" />
      <SessionTabs base="/dev/m2" sessionId={S} current="log" />
      <SessionLog
        events={events}
        combats={[goblinFight]}
        appearances={appearances.filter((a) => a.session_id === "s5").map((a) => ({ ...a, name: byId.get(a.entity_id)!.name, type: byId.get(a.entity_id)!.type }))}
        resolve={makeResolver(W, index)}
        worldId={W}
        filter={typeof sp.kind === "string" ? sp.kind : undefined}
        baseHref="/dev/m2/log"
      />
    </Frame>
  );
}
