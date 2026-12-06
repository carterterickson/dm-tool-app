"use client";

import Link from "next/link";

export function PrintButton({ back }: { back: string }) {
  return (
    <div className="mx-auto flex w-full max-w-2xl justify-between gap-2 print:hidden">
      <Link href={back} className="min-h-11 content-center text-sm text-muted underline">
        ← Back to the world
      </Link>
      <button type="button" onClick={() => window.print()} className="min-h-11 sm:min-h-9 rounded-md border border-border bg-surface px-4 text-sm font-medium">
        Print
      </button>
    </div>
  );
}
