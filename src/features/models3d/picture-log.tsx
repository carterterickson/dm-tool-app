"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { RapidLibrary } from "./entry-pictures";
import type { TripoAccount, TripoTry } from "./tripo/data";
import { isActive, TripoConnect, TripoNotice, TryRow, useTripoPoll } from "./tripo-ui";

/** Assets → AI pictures: your Rapid Assets pictures to bring in, and every picture try in the world. DM only. */
export function PictureLog({ worldId, account, tries, children }: { worldId: string; account: TripoAccount; tries: TripoTry[]; children?: React.ReactNode }) {
  const router = useRouter();
  const pollError = useTripoPoll(worldId, tries.some((t) => isActive(t.status)));
  const done = tries.filter((t) => t.status === "done").length;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">AI pictures</h1>
        <p className="text-sm text-muted">
          Made by Rapid Assets. Ask for one from any entry’s Pictures button, or from the{" "}
          <Link href={`/w/${worldId}/assets/models`} className="text-accent hover:underline">
            build list
          </Link>
          . This month: <b className="tabular-nums text-text">{account.rapid.monthCredits.toLocaleString()}</b> credits · {done} done in this world.
        </p>
        <div>
          <TripoConnect account={account} service="rapid" compact />
        </div>
      </header>
      <TripoNotice />
      {children}
      <RapidLibrary worldId={worldId} account={account} onDone={() => router.refresh()} />
      <section aria-label="Picture log" className="flex flex-col gap-2">
        <h2 className="text-base font-semibold">Picture log</h2>
        {!tries.length ? (
          <p className="text-sm text-muted">No pictures yet.</p>
        ) : (
          <ol className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface">
            {tries.map((t) => (
              <TryRow key={t.id} t={t} showName />
            ))}
          </ol>
        )}
      </section>
      {pollError && (
        <p role="alert" className="text-sm text-bad">
          {pollError}
        </p>
      )}
    </div>
  );
}
