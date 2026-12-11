import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { button, buttonQuiet, card, input, label, panel, progressFill, progressTrack, select, textarea } from "@/components/ui/styles";
import { ShellFrame } from "@/features/shell/app-shell";
import { KitDemo } from "./kit-demo";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("UI kit") };

// Sample data only; no database reads. Hidden on the production site.
const worlds = [
  {
    id: "w1",
    name: "The Shattered Coast",
    archived_at: null,
    campaigns: [
      { id: "c1", name: "Salt and Ash", archived_at: null },
      { id: "c2", name: "Season Two", archived_at: null },
    ],
  },
  { id: "w2", name: "Homebrew Test World", archived_at: null, campaigns: [] },
];

const swatches = [
  ["accent", "bg-accent"],
  ["accent-soft", "bg-accent-soft"],
  ["spark", "bg-spark"],
  ["lifeline", "bg-lifeline"],
  ["dm-only", "bg-dm-only"],
  ["pc", "bg-pc"],
  ["foe", "bg-foe"],
  ["good", "bg-good"],
  ["warn", "bg-warn"],
  ["bad", "bg-bad"],
] as const;

export default function UiKit() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId="w1" campaignId="c1">
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">UI kit</h1>

        <section className="flex flex-wrap gap-2">
          <button className={button}>Primary</button>
          <button className={buttonQuiet}>Quiet</button>
          <button className={button} disabled>
            Disabled
          </button>
          <button className="inline-flex min-h-11 items-center rounded-full bg-lifeline px-4 text-sm font-semibold text-lifeline-text sm:min-h-9">
            Off-script
          </button>
        </section>

        <section aria-label="Empty states" className="grid gap-3 sm:grid-cols-2">
          <EmptyState icon="people" title="No NPCs yet." hint="Add the first person your party will meet." />
          <EmptyState icon="map" title="No maps yet." hint="Upload a map image to pin places on it." />
          <EmptyState compact icon="calendar" title="No sessions planned." hint="Plan one from Prep." />
        </section>

        <input
          className={input}
          placeholder="Search lore, NPCs, places…"
          aria-label="Sample input"
        />

        <div className={`${card} flex flex-col gap-2`}>
          <h2 className="font-semibold">Mirela Voss</h2>
          <p className="text-muted">
            Harbor master of Gullstone. Owes the Tide Guild.
          </p>
          <div className="rounded-md border border-dm-only-line bg-dm-only-soft p-3 text-sm">
            <span className="font-semibold text-dm-only">DM only:</span> She
            sold the party&apos;s ship manifest to the smugglers.
          </div>
        </div>

        {/* Cadence layer (DESIGN.md): every shared part on the tokens. */}
        <section aria-label="Cadence parts" className={`${panel} flex flex-col gap-[var(--gap-item)]`}>
          <p className="eyebrow">Cadence parts</p>
          <h2 className="text-xl">A page panel with a section title</h2>
          <p className="story">Story text sits in Literata at 17px on a 1.55 line, so read-aloud passages feel like a page of a book.</p>
          <div className="grid gap-[var(--gap-item)] sm:grid-cols-2">
            <label className={label}>
              Field
              <input className={input} placeholder="10px corners" />
            </label>
            <label className={label}>
              Select
              <select className={select} defaultValue="b">
                <option value="a">Option A</option>
                <option value="b">Option B</option>
              </select>
            </label>
            <label className={`${label} sm:col-span-2`}>
              Text area
              <textarea className={textarea} rows={2} placeholder="Notes…" />
            </label>
          </div>
          <div className="flex flex-col gap-1">
            <div className={progressTrack} role="progressbar" aria-label="Sample progress" aria-valuemin={0} aria-valuemax={8} aria-valuenow={3}>
              <div className={progressFill} style={{ width: "37.5%" }} />
            </div>
            <span className="text-xs text-muted">3 of 8 steps ready</span>
          </div>
          <div className={card}>
            <h3 className="text-lg font-semibold">A card inside the panel</h3>
            <p className="text-sm text-muted">16px corners, a hairline, fluid padding.</p>
          </div>
        </section>

        <table className="w-full text-sm">
          <thead className="text-left text-muted">
            <tr>
              <th className="py-1 font-medium">Init</th>
              <th className="py-1 font-medium">Name</th>
              <th className="py-1 text-right font-medium">HP</th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            <tr className="bg-accent-soft">
              <td className="py-1 pl-1">18</td>
              <td className="py-1 font-sans text-pc">Rook</td>
              <td className="py-1 pr-1 text-right text-good">34/40</td>
            </tr>
            <tr>
              <td className="py-1 pl-1">14</td>
              <td className="py-1 font-sans text-foe">Sea hag</td>
              <td className="py-1 pr-1 text-right text-warn">21/52</td>
            </tr>
            <tr>
              <td className="py-1 pl-1">9</td>
              <td className="py-1 font-sans text-foe">Drowned one</td>
              <td className="py-1 pr-1 text-right text-bad">4/22</td>
            </tr>
          </tbody>
        </table>

        <KitDemo />

        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {swatches.map(([name, cls]) => (
            <li
              key={name}
              className="flex flex-col items-start gap-1 text-xs text-muted"
            >
              <span
                className={`h-8 w-full rounded-md border border-border ${cls}`}
              />
              {name}
            </li>
          ))}
        </ul>
      </main>
    </ShellFrame>
  );
}
