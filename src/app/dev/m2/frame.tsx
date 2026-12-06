import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ShellFrame } from "@/features/shell/app-shell";
import { C, index, W, worlds } from "./sample";

/** Shell around each M2 preview; 404 in production. */
export function Frame({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <ShellFrame worlds={worlds} worldId={W} campaignId={C} area="remember" paletteIndex={index}>
      <main className={`mx-auto flex w-full ${wide ? "max-w-5xl" : "max-w-4xl"} flex-col gap-4 px-4 py-6`}>{children}</main>
    </ShellFrame>
  );
}

export function Head({ title, sub }: { title: string; sub?: string }) {
  return (
    <div>
      <p className="eyebrow">Remember</p>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {sub && <p className="text-sm text-muted">{sub}</p>}
    </div>
  );
}
