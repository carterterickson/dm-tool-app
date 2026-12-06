import Link from "next/link";
import type { StoryRow } from "@/features/sessions/prep";
import { conclusionCheck } from "./living";
import { Badge, lore, type Ctx } from "./ui";

/**
 * Three-clue warnings (T-03.05.03): open conclusions the party can reach through fewer than
 * three clues, shown on the prep sheet and the threads board. Renders nothing when all are covered.
 */
export function ClueWarnings({ ctx, rows, className = "" }: { ctx: Ctx; rows: StoryRow[]; className?: string }) {
  const weak = conclusionCheck(rows).filter((c) => c.warn);
  if (weak.length === 0) return null;
  return (
    <section aria-label="Three-clue warnings" className={`flex flex-col gap-2 rounded-lg border border-warn bg-surface p-3 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">
          {weak.length === 1 ? "1 conclusion has" : `${weak.length} conclusions have`} fewer than three clues
        </h2>
        <Link href={`/w/${ctx.worldId}/c/${ctx.campaignId}/story/mysteries`} className="text-xs text-accent hover:underline">
          Open the clue map
        </Link>
      </div>
      <ul className="flex flex-col gap-1">
        {weak.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
            <Link href={lore(ctx, c.id)} className="min-w-0 truncate hover:underline">
              {c.name}
            </Link>
            <Badge tone="warn">
              {c.reachable} of 3 clues{c.found ? ` · ${c.found} found` : ""}
            </Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}
