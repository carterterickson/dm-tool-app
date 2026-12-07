// The system prompt every AI call sends. Pure, so it is unit-tested.
import { briefBlock, CRAFT } from "./craft";

/** System prompt blocks: craft guide, then the brief (cached), then this button's job. */
export function systemBlocks(job: string, brief?: string) {
  const blocks: { type: "text"; text: string; cache_control?: { type: "ephemeral" } }[] = [{ type: "text", text: CRAFT }];
  if (brief?.trim()) blocks.push({ type: "text", text: briefBlock(brief) });
  blocks[blocks.length - 1].cache_control = { type: "ephemeral" };
  blocks.push({ type: "text", text: `<job>\n${job.trim()}\n</job>` });
  return blocks;
}
