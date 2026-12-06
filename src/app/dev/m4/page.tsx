import Link from "next/link";
import { notFound } from "next/navigation";

const pages = [
  ["map", "Battle map with fog, tokens and TV controls"],
  ["maps", "Map gallery"],
  ["world", "World map with pins, regions, routes and travel time"],
  ["dungeon", "Run a dungeon room by room; reveal rooms on the map"],
  ["assets", "Asset library"],
  ["handouts", "Handouts"],
] as const;

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-2 px-4 py-8">
      <h1 className="text-2xl font-semibold">M4 previews (sample data)</h1>
      {pages.map(([p, label]) => (
        <Link key={p} href={`/dev/m4/${p}`} className="underline">
          {label}
        </Link>
      ))}
      <Link href="/tv" className="underline" target="_blank">
        TV display (open next to the map preview)
      </Link>
    </main>
  );
}
