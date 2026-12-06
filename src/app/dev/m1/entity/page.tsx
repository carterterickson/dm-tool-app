import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { entityTimeline } from "@/features/history/entity-timeline";
import { EntityTimeline } from "@/features/history/entity-timeline-view";
import { EntityView } from "@/features/lore/entity-view";
import { readCalendar } from "@/features/worldbuilding/calendar";
import { libResolver, makeResolver } from "@/features/lore/resolver";
import { ShellFrame } from "@/features/shell/app-shell";
import { pageTitle } from "@/lib/site";
import { UnlinkedPreview } from "./unlinked-preview";
import { C, id, index, ruleEntries, W, worlds } from "../sample";

export const metadata: Metadata = { title: pageTitle("Entity preview") };

// Homebrew Library entries for the wiki embeds (T-12.10).
const LIB = {
  "spell:ember lance": {
    id: id(950), kind: "spell" as const, name: "Ember Lance", summary: "Level 2 Evocation (Sorcerer, Wizard)", source: "Homebrew",
    data: { name: "Ember Lance", level: 2, school: "Evocation", classes: ["Sorcerer", "Wizard"], casting_time: "Bonus Action", range: "60 feet", components: ["V", "S", "M"], material: "a sliver of charcoal", duration: "Instantaneous", description: "A lance of embers strikes one creature you can see within range. It takes 3d6 Fire damage.", higher_level: "Using a Higher-Level Spell Slot. The damage increases by 1d8 for each spell slot level above 2." },
  },
  "magic_item:lantern of quiet stars": {
    id: id(951), kind: "magic_item" as const, name: "Lantern of Quiet Stars", summary: "Wondrous Item, Rare", source: "Homebrew",
    data: { name: "Lantern of Quiet Stars", category: "Wondrous Item", rarity: "Rare", attunement: true, attunement_by: "", description: "While lit, this lantern sheds dim light in a 20-foot radius, and sound doesn't travel through that light." },
  },
};

// Sample timeline: two events about Ysolde, three sessions she appeared in (T-02.06.04).
const s = (n: number, title: string, date: string) => ({ id: `s${n}`, number: n, title, in_world_date: date, campaign_id: C });
const timeline = entityTimeline(readCalendar({}), id(10), {
  events: [
    { id: id(400), name: "Ysolde named harbormaster", summary: "The old harbormaster drowned; the Guild backed her.", status: "happened", fields: { date: "1187", who: `@[Ysolde Varn](${id(10)})` } },
    { id: id(401), name: "The Saltmarsh Mill burns", summary: "Started at night; the ledger went with it.", status: "happened", fields: { date: "3 Deepfrost 1203", who: `@[Ysolde Varn](${id(10)}) and the Tide Guild` } },
    { id: id(402), name: "The Guild audit", summary: "", status: "planned", fields: { who: `@[Ysolde Varn](${id(10)})` } },
  ],
  sessions: [s(2, "Fog over Duskport", "1 Deepfrost 1203"), s(4, "Smoke over the mill", "4 Deepfrost 1203"), s(5, "The ledger", "")],
  appearances: [
    { role: "mentioned", note: "", session_id: "s2" },
    { role: "met", note: "Hired the party to find the arsonist", session_id: "s4" },
    { role: "revealed", note: "Her signet ring matches the burned crest", session_id: "s5" },
  ],
  log: [{ kind: "note", text: "Offered the party a reward to find the arsonist", session_id: "s4", created_at: "2026-11-28T20:00:00Z" }],
});

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} area="lore" paletteIndex={index} back={{ href: "/dev/m1/lore", label: "NPCs" }}>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 xl:max-w-5xl">
        <EntityView portrait={null}
          worldId={W}
          resolve={makeResolver(W, index)}
          stats={{ "goblin warrior": ruleEntries[id(900)] }}
          entries={LIB}
          resolveLib={libResolver(Object.values(LIB))}
          data={{
            entity: {
              id: id(10), name: "Ysolde Varn", type: "npc", summary: "Harbormaster of Duskport. Owes the Tide Guild.", status: "alive",
              tags: ["duskport", "tide-guild"], aliases: ["The Grey Lady"], visibility: "dm",
              fields: { role: "Harbormaster", want: "To keep the guild's books out of the magistrate's hands", voice: "Clipped and formal; taps her signet ring", like: "A tired Cersei", pc_link: id(50) },
            },
            open: { md: `Runs the harbor office above @[The Drowned Eel](${id(21)}). Everyone owes her a favor.\n\n> Grey coat, salt-white hair, ink on every finger. She doesn't look up when you enter.\n\n- [x] Met the party in session 4\n- [ ] Ask about the mill fire` },
            dm: { md: `Paid @[Captain Marrow](${id(12)}) to vanish. She keeps an @[Ember Lance](lib:${id(950)}) scroll in her desk and a @[Lantern of Quiet Stars](lib:${id(951)}) by the window.\n\n[[spell:Ember Lance]]\n\n[[item:Lantern of Quiet Stars]]\n\n Her bodyguard if things turn ugly:\n\n[[stat:Goblin Warrior]]`, fields: { secret: "She set the fire at @[Saltmarsh Mill](" + id(22) + ") to burn the guild ledger." } },
            backlinks: [
              { id: id(70), name: "Ysolde set the fire to hide the guild's ledger", type: "secret", context: "Ysolde Varn set the fire", dm_only: true },
              { id: id(21), name: "The Drowned Eel", type: "location", context: "Upstairs: the office of Ysolde Varn", dm_only: false },
              { id: id(30), name: "The Tide Guild", type: "faction", context: "leader", dm_only: false },
            ],
            parent: { id: id(20), name: "Duskport", type: "location" },
            children: [],
            appearances: [{ kind: "note", text: "Offered the party a reward to find the arsonist", created_at: "2026-11-28T20:00:00Z", session: { id: "s4", number: 4, title: "", campaign_id: C } }],
          }}
        />
        <UnlinkedPreview
          worldId={W}
          rows={[
            { id: id(11), name: "Brann Kettle", type: "npc", dm: false, hits: ["Owes Ysolde two months of harbor fees and avoids the office."] },
            { id: id(30), name: "The Tide Guild", type: "faction", dm: true, hits: ["The Grey Lady keeps our second ledger.", "If Ysolde talks, the guild burns."] },
          ]}
        />
        <EntityTimeline worldId={W} entityId={id(10)} name="Ysolde Varn" timeline={timeline} />
      </main>
    </ShellFrame>
  );
}
