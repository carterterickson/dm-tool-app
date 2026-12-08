"use client";

import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import { AfterFlow } from "@/features/after/after-flow";
import { RenownAuto } from "@/features/renown/renown-auto";
import type { AutoRenown } from "@/features/renown/renown";
import type { Update } from "@/features/after/after";
import { DebriefForm } from "@/features/memory/debrief-form";
import { Quiz } from "@/features/memory/quiz";
import { RecapEditor } from "@/features/memory/recap-editor";
import { ImportNotes } from "@/features/vault/import-notes";
import { createsFor, readDraft, type StepKey } from "@/features/setup/wizard";
import { SetupWizard } from "@/features/setup/setup-wizard";

const wait = () => new Promise((r) => setTimeout(r, 150));

export function DebriefPreview(props: Omit<ComponentProps<typeof DebriefForm>, "api">) {
  const router = useRouter();
  return <DebriefForm {...props} api={{ save: wait, finish: async () => { await wait(); router.push("/dev/m2/recap"); } }} />;
}
/** The After flow with in-tab fakes. "Draft with AI" returns a canned recap and two cards. */
export function AfterPreview(props: Omit<ComponentProps<typeof AfterFlow>, "api"> & { aiCards: Update[]; aiRecap: string; realWhisper?: boolean }) {
  const { aiCards, aiRecap, realWhisper, ...rest } = props;
  return (
    <AfterFlow
      {...rest}
      api={{
        save: wait,
        answer: wait,
        saveRecap: wait,
        share: wait,
        draft: async () => (await wait(), { ok: true as const, recap: aiRecap, added: aiCards, cost: 0.04 }),
        finish: async () => (await wait(), { href: "/dev/m2/remember" }),
      }}
      // Previews fake the speech model (say how much audio each part had) unless ?engine=whisper.
      engine={realWhisper ? undefined : async (audio) => (await wait(), `DM: (preview) ${Math.round(audio.length / 16000)} seconds of table talk.`)}
    />
  );
}
export function RecapPreview(props: Omit<ComponentProps<typeof RecapEditor>, "api">) {
  return <RecapEditor {...props} api={{ save: wait, shared: wait }} />;
}
export function QuizPreview(props: Omit<ComponentProps<typeof Quiz>, "api">) {
  return <Quiz {...props} api={{ rate: wait }} />;
}

const sampleVault = [
  { path: "Coast Vault/NPCs/Captain Marrow.md", text: "---\naliases: [Marrow]\nstatus: missing\n---\nSmuggler captain who owes [[The Tide Guild]]. Last seen near [[Saltmarsh Mill]].\n\n%%Hiding in the marsh with the ledger.%%" },
  { path: "Coast Vault/NPCs/Sister Wren.md", text: "Priest of the drowned god at [[Gull Chapel]]. #npc" },
  { path: "Coast Vault/Places/Gull Chapel.md", text: "Tide-washed chapel on the sea wall. ![[chapel.png]]" },
  { path: "Coast Vault/Places/Duskport.md", text: "Fog-bound harbor town." },
  { path: "Coast Vault/Factions/The Salt Choir.md", text: "Smugglers who sing their codes. Led by [[Captain Marrow]]; rivals of [[Old Harbor Watch]]." },
  { path: "Coast Vault/.obsidian/app.json", text: "{}" },
];

export function ImportPreview({ existing, empty }: { existing: { id: string; name: string; aliases: string[] }[]; empty?: boolean }) {
  return (
    <ImportNotes
      worldId="00000000-0000-4000-8000-000000000001"
      existing={existing}
      initialFiles={empty ? undefined : sampleVault}
      api={{ importNotes: async (_w, items) => (await wait(), { created: items.length }), relinkImported: async () => (await wait(), { links: 4 }) }}
    />
  );
}

let fakeId = 0;
export function SetupPreview(props: Omit<ComponentProps<typeof SetupWizard>, "api">) {
  return (
    <SetupWizard
      {...props}
      api={{
        applySetupStep: async ({ step, draft }) => {
          await wait();
          if (step === "zero") return { created: [], sessionId: "00000000-0000-4000-8000-000000000003" };
          const made = createsFor(step as StepKey, readDraft(draft));
          return { created: made.map((m) => ({ id: `00000000-0000-4000-8000-${String(900 + fakeId++).padStart(12, "0")}`, name: m.name, type: m.type })) };
        },
      }}
    />
  );
}

/** Renown after the session, with stand-ins for the server: two changes, Undo and Change work locally. */
const scores: Record<string, number> = { t1: 3, t2: 0 };
let rec: AutoRenown = { at: "2026-12-05T23:00:00Z", session: 5, changes: [] };
const renownApi = {
    run: async () => {
      await new Promise((r) => setTimeout(r, 150));
      if (!rec.changes.length) {
        scores.t1 += 1;
        scores.t2 -= 1;
      }
      rec = {
        ...rec,
        changes: [
          { id: "c1", trackId: "t1", name: "The Tide Guild", by: 1, why: "They sided with the dockers at the Drowned Eel", state: "auto" },
          { id: "c2", trackId: "t2", name: "House Fenmoor", by: -1, why: "They humiliated the harbor watch", state: "auto" },
        ],
      };
      return { rec, scores: { ...scores } };
    },
    settle: async ({ changeId, to }: { sessionId: string; changeId: string; to: number }) => {
      await new Promise((r) => setTimeout(r, 100));
      const c0 = rec.changes.find((c) => c.id === changeId)!;
      const net = c0.state === "undone" ? 0 : c0.state === "changed" ? (c0.now ?? c0.by) : c0.by;
      scores[c0.trackId] += to - net;
      rec = { ...rec, changes: rec.changes.map((c) => (c.id === changeId ? { ...c, state: to === 0 ? "undone" : to === c.by ? "auto" : "changed", ...(to === 0 || to === c.by ? {} : { now: to }) } : c)) };
      return { rec, scores: { ...scores } };
    },
} as unknown as ComponentProps<typeof RenownAuto>["api"];

export function RenownPreview() {
  return <RenownAuto sessionId="s" initial={null} runNow scores={{ t1: 3, t2: 0 }} worldHref="/dev/m3/world#renown" api={renownApi} />;
}
