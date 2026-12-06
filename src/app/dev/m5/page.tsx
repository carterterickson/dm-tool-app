import Link from "next/link";
import { notFound } from "next/navigation";

const pages = ["home", "wiki", "entity", "character", "aids", "journal", "party", "players", "join", "pitch", "approvals"];

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-2 px-4 py-8">
      <h1 className="text-2xl font-semibold">M5 player portal previews (sample data)</h1>
      {pages.map((p) => (
        <Link key={p} href={`/dev/m5/${p}`} className="underline">
          {p}
        </Link>
      ))}
    </main>
  );
}
