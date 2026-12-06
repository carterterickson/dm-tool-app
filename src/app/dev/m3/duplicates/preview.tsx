"use client";

import { DuplicateList } from "@/features/lore/duplicate-list";
import type { DupPair } from "@/features/lore/duplicates";
import { W } from "../../m1/sample";

export function DuplicatesPreview({ pairs }: { pairs: DupPair[] }) {
  return <DuplicateList worldId={W} pairs={pairs} custom={["owes a debt to"]} act={{ notDup: async () => {}, related: async () => {} }} />;
}
