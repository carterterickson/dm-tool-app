import Link from "next/link";
import { notFound } from "next/navigation";
import { VIEWS } from "./preview";

export default function Page() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-2 px-4 py-8">
      <h1 className="text-2xl font-semibold">M3 previews (sample data)</h1>
      {VIEWS.map((v) => (
        <Link key={v} href={`/dev/m3/${v}`} className="underline">
          {v}
        </Link>
      ))}
    </main>
  );
}
