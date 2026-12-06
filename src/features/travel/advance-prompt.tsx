"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonQuiet } from "@/components/ui/styles";
import { advanceToday } from "@/features/worldbuilding/actions";

/** Moves the world's date, then prompts a world turn (T-04.08.03). */
export function AdvanceAndPrompt({
  worldId,
  calendarId,
  days,
  label,
  worldTurnHref,
  preview = false,
}: {
  worldId: string;
  calendarId?: string;
  days: number;
  label: string;
  worldTurnHref?: string;
  preview?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState("");
  if (!calendarId || days <= 0) return null;

  const go = () => {
    setError("");
    if (preview) {
      setDone(`${days} days later (preview)`);
      return;
    }
    start(async () => {
      try {
        setDone(await advanceToday({ worldId, calendarId, amount: days, unit: "days" }));
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't move the date");
      }
    });
  };

  if (done)
    return (
      <div role="status" className="flex flex-col gap-1 rounded-md border border-border bg-surface p-3 text-sm">
        <p>
          It’s now <span className="font-medium">{done}</span>.
        </p>
        {worldTurnHref && (
          <p>
            {days} days passed, so the world moved too.{" "}
            <Link href={worldTurnHref} className="font-medium text-accent underline">
              Run a world turn
            </Link>
          </p>
        )}
      </div>
    );

  return (
    <div className="flex flex-col gap-1">
      <button type="button" className={`${buttonQuiet} min-h-9 self-start px-3`} disabled={pending} onClick={go}>
        {label}
      </button>
      {error && (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
