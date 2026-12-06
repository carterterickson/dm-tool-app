import Link from "next/link";
import { notFound } from "next/navigation";

const pages = ["lore", "entity", "form", "inbox", "prep", "story", "cockpit", "encounters", "encounter", "zero", "scenes"];

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-2 px-4 py-8">
      <h1 className="text-2xl font-semibold">M1 previews (sample data)</h1>
      {pages.map((p) => (
        <Link key={p} href={`/dev/m1/${p}`} className="underline">
          {p}
        </Link>
      ))}
    </main>
  );
}
