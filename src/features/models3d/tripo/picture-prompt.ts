import "server-only";
import type { Answers, ModelKind } from "../catalog";
import { condensePrompt, type Condensed } from "../condense";
import { loreLooksFor } from "../lore-looks";
import { picturePrompt } from "../tripo-prompt";

// The picture prompt for a request, condensed once per wording (AI costs money; the page asks often).
const memo = new Map<string, Promise<Condensed>>();

export async function picturePromptFor(kind: ModelKind, answers: Answers, hidden?: string | null, includeHidden = false, worldId?: string): Promise<Condensed & { full: number }> {
  // Carter, Dec 11: the usual look of anything named goes in, so the DM never types it.
  const looks = worldId ? await loreLooksFor(worldId, kind, answers) : undefined;
  const full = picturePrompt({ kind, answers, hidden: hidden ?? undefined, includeHidden, looks });
  let p = memo.get(full);
  if (!p) {
    p = condensePrompt(full);
    memo.set(full, p);
    if (memo.size > 200) memo.delete(memo.keys().next().value!);
    p.catch(() => memo.delete(full));
  }
  return p.then((c) => ({ ...c, full: full.length }));
}
