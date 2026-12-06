import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AutoImportTool } from "@/features/library/auto-import-tool";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Whole-book import") };

// The whole-book importer with a sample book and no database reads, for tests and
// screenshots. Saving fails here on purpose (the sample book doesn't exist).
export default function DevAutoImportPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        Whole-book import
      </h1>
      <AutoImportTool
        books={[
          { id: "00000000-0000-0000-0000-000000000000", title: "Sample book" },
        ]}
        creatureNames={[]}
        spellNames={["Ember Lance", "Frost Needle", "Gloom Veil"]}
        itemNames={[]}
      />
    </main>
  );
}
