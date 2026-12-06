"use client";

import { button } from "@/components/ui/styles";

// Errors are logged by Vercel (runtime logs); this is what Carter sees.
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-4 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Something broke</h1>
      <p className="text-muted">
        Your data is safe. Try again, and if it keeps happening, send Claude
        this code:{" "}
        <span className="font-mono">{error.digest ?? "no code"}</span>
      </p>
      <button onClick={reset} className={`${button} self-start`}>
        Try again
      </button>
    </main>
  );
}
