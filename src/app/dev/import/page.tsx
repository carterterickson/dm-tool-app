import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ImportTool } from "@/features/library/import-tool";
import { pageTitle } from "@/lib/site";

export const metadata: Metadata = { title: pageTitle("Import tool") };

// The PDF import tool with a sample book and no database reads, for tests and screenshots.
// Saving fails here on purpose (the sample book doesn't exist). Hidden on the production site.
export default function DevImportPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-semibold tracking-tight">Import tool</h1>
      <ImportTool
        books={[
          { id: "00000000-0000-0000-0000-000000000000", title: "Sample book" },
        ]}
      />
    </main>
  );
}
