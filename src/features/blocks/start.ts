import type { BlockStart } from "./block-flow";
import { starterBlock } from "./starter";

/** A starter block as the flow's starting values: type, variant and job set, name and line filled. */
export function startFromStarter(id: string | string[] | undefined): BlockStart | undefined {
  const b = typeof id === "string" ? starterBlock(id) : undefined;
  return b ? { type: b.type, variant: b.variant, job: b.job, name: b.name, summary: b.summary, fields: { ...b.fields } } : undefined;
}

