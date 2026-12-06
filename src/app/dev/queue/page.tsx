import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QueueItem, type QueuedEntry } from "@/features/library/queue-item";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Review queue") };

// Two homebrew entries as the importer would queue them, for tests and screenshots.
// Saving fails here on purpose (they aren't in the database).
const SPELL = `EMBER LANCE
Level 2 Evocation (Sorcerer, Wizard)
Casting Time: Action
Range: 60 feet
Components: V, S, M (a sliver of charcoal)
Duration: Instantaneous
A lance of embers strikes one creature you can see
within range. It takes 3:0 Fire damage.`;

const SRD_COPY = {
  name: "Ember Lance",
  level: 2,
  school: { name: "Evocation" },
  classes: [{ name: "Sorcerer" }, { name: "Wizard" }],
  casting_time: "Action",
  range: "90 feet",
  components: ["V", "S", "M"],
  material: "a sliver of charcoal",
  duration: "Instantaneous",
  description:
    "A lance of embers strikes one creature you can see within range. It takes 3d6 Fire damage.",
};

const NEEDLE = `FROST NEEDLE
Evocation Cantrip (Wizard)
Casting Time: Action
Range: 30 feet
Components: V
Duration: Instantaneous
A needle of ice strikes a creature. It takes 3:0 Cold damage.`;

const ENTRIES: QueuedEntry[] = [
  {
    id: "00000000-0000-0000-0000-000000000001",
    kind: "spell",
    name: "Ember Lance",
    pdfPage: 12,
    bookPage: 10,
    book: "Sample book",
    image: null,
    reads: { text: SPELL, reference: { data: SRD_COPY } },
  },
  {
    id: "00000000-0000-0000-0000-000000000002",
    kind: "spell",
    name: "Frost Needle",
    pdfPage: 12,
    bookPage: 10,
    book: "Sample book",
    image: null,
    reads: { text: NEEDLE },
  },
];

export default function DevQueuePage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-semibold tracking-tight">Review queue</h1>
      {ENTRIES.map((e) => (
        <QueueItem
          key={e.id}
          entry={e}
          knownNames={["Ember Lance", "Frost Needle"]}
        />
      ))}
    </main>
  );
}
