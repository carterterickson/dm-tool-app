import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PrintPage, readKind } from "@/features/print/print-page";
import { pageTitle } from "@/lib/site";
import { story } from "../../m1/sample";
import { m6Rows } from "../sample";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const metadata: Metadata = { title: pageTitle("Print preview") };

// Sample spells written for the preview (not SRD text).
const spells = [
  { id: "sp1", name: "Shield", summary: "", data: { level: 1, school: { name: "Abjuration" }, casting_time: "Reaction", range: "Self", components: ["V", "S"], duration: "1 round", description: "A shimmering barrier springs up when you're hit. Until your next turn you gain +5 AC, including against the triggering attack." } },
  { id: "sp2", name: "Light", summary: "", data: { level: 0, school: { name: "Evocation" }, casting_time: "Action", range: "Touch", components: ["V", "M"], material: "a firefly", duration: "1 hour", description: "An object you touch glows like a torch." } },
  { id: "sp3", name: "Tidecall", summary: "", data: { level: 3, school: { name: "Conjuration" }, casting_time: "Action", range: "60 feet", components: ["V", "S"], duration: "1 minute", concentration: true, description: "Homebrew. A wave rises from the nearest water and crashes into a 20-foot line. Each creature there makes a Strength save or is knocked prone and pushed 15 feet.", higher_level: "Using a higher-level slot: the line grows 10 feet per slot level above 3." } },
];

// A drawn stand-in for an uploaded portrait.
const portrait = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="#cfd8d3"/><circle cx="48" cy="38" r="18" fill="#7a6a58"/><path d="M14 96c4-22 18-32 34-32s30 10 34 32z" fill="#3d4f5c"/><path d="M30 34c2-14 34-14 36 0-6-6-30-6-36 0z" fill="#e8e4dc"/></svg>',
)}`;

type Props = PageProps<"/dev/m6/print">;

export default function Page(props: Props) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <Suspense fallback={<PageSkeleton label="Loading…" />}>
      <Preview {...props} />
    </Suspense>
  );
}

async function Preview({ searchParams }: Props) {
  const sp = await searchParams;
  const kind = readKind(sp.kind);
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const rows = [
    ...m6Rows.filter((r) => r.type === "item" || r.type === "npc"),
    ...story.filter((r) => r.type === "pc").map((r) => ({ ...r, tags: [] })),
    { id: "it2", name: "Silver hook pendant", type: "item", summary: "Worth 25 gp to the right buyer", status: "", tags: [], fields: { rarity: "common", does: "Warm to the touch near deep water." } },
  ];
  const npcExtra: Record<string, Record<string, string>> = {
    "Ysolde Varn": { role: "Harbormaster", want: "To keep the guild's books hidden", voice: "Clipped and formal; taps her signet ring" },
    "Brann Kettle": { role: "Innkeeper", want: "Quiet nights", voice: "Booming, laughs at his own jokes" },
  };
  const filled = rows.map((r) => (npcExtra[r.name] ? { ...r, fields: { ...r.fields, ...npcExtra[r.name] }, ...(r.name === "Ysolde Varn" ? { image: portrait } : {}) } : r));
  return (
    <PrintPage
      base="/dev/m6/print"
      backHref="/dev/m6"
      kind={kind}
      rows={filled}
      ids={str(sp.ids).split(",").filter(Boolean)}
      spellNames={kind === "spells" ? str(sp.spells) || "Shield, Light, Tidecall" : ""}
      spells={kind === "spells" ? spells : []}
    />
  );
}
