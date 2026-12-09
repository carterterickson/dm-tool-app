"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { pickTripoTry } from "./tripo-actions";
import type { TripoAccount, TripoTry } from "./tripo/data";
import { isActive, TripoConnect, TryRow, useTripoPoll } from "./tripo-ui";

/** Every Tripo and Rapid Assets try in the world, newest first (pick 5 C: the full log). DM only. */
export function TripoLog({ worldId, account, tries }: { worldId: string; account: TripoAccount; tries: TripoTry[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const pollError = useTripoPoll(worldId, tries.some((t) => isActive(t.status)));
  const done = tries.filter((t) => t.status === "done").length;
  const failed = tries.filter((t) => ["failed", "expired", "cancelled"].includes(t.status)).length;
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">3D model log</h1>
        <p className="text-sm text-muted">
          This month across your worlds: Tripo <b className="tabular-nums text-text">{account.monthCredits.toLocaleString()}</b> credits · Rapid Assets{" "}
          <b className="tabular-nums text-text">{account.rapid.monthCredits.toLocaleString()}</b> credits. In this world {done} done, {failed} failed.
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <TripoConnect account={account} compact />
          <TripoConnect account={account} compact service="rapid" />
        </div>
      </header>
      {!tries.length ? (
        <p className="text-sm text-muted">
          No tries yet. Open a request on the{" "}
          <Link href={`/w/${worldId}/assets/models`} className="text-accent hover:underline">
            build list
          </Link>{" "}
          and press Generate 3D model.
        </p>
      ) : (
        <ol aria-busy={pending} className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface">
          {tries.map((t) => (
            <TryRow
              key={t.id}
              t={t}
              showName
              onUse={() =>
                start(async () => {
                  try {
                    await pickTripoTry({ id: t.id });
                    router.refresh();
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Couldn't use that one.");
                  }
                })
              }
            />
          ))}
        </ol>
      )}
      {(error || pollError) && (
        <p role="alert" className="text-sm text-bad">
          {error || pollError}
        </p>
      )}
    </div>
  );
}
