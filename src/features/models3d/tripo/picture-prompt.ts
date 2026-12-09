import "server-only";
import type { Answers, ModelKind } from "../catalog";
import { condensePrompt, type Condensed } from "../condense";
import { picturePrompt } from "../tripo-prompt";

// The picture prompt for a request, condensed once per wording (AI costs money; the page asks often).
const memo = new Map<string, Promise<Condensed>>();

export function picturePromptFor(kind: ModelKind, answers: Answers, hidden?: string | null, includeHidden = false): Promise<Condensed & { full: number }> {
  const full = picturePrompt({ kind, answers, hidden: hidden ?? undefined, includeHidden });
  let p = memo.get(full);
  if (!p) {
    p = condensePrompt(full);
    memo.set(full, p);
    if (memo.size > 200) memo.delete(memo.keys().next().value!);
    p.catch(() => memo.delete(full));
  }
  return p.then((c) => ({ ...c, full: full.length }));
}
