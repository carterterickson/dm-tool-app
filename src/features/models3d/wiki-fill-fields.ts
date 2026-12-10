// Which request fields the wiki can fill (Carter's note #516): free-text fields only, so the
// AI never picks a chip, a size or a detail level for the DM. Pure, so it is unit-tested.
import { DETAIL_CARDS, KIND_CARDS, QUICK_CARDS, type Answers, type Field, type ModelKind } from "./catalog";

/** Detail cards with nothing the wiki could say (pictures, links, colour swatches, detail level). */
const SKIP = new Set(["ref_pics", "refs", "colors", "level"]);

export function wikiFillFields(kind: ModelKind): Field[] {
  const must = QUICK_CARDS.flatMap((c) => c.fields).filter((f) => f.key === "must");
  return [...KIND_CARDS[kind].fields, ...DETAIL_CARDS.flatMap((c) => c.fields), ...must].filter((f) => (f.kind === "text" || f.kind === "long") && !SKIP.has(f.key));
}

/** Adds the wiki's answers to empty fields only: anything the DM typed stays as it is. */
export function mergeWikiFill(a: Answers, fill: Answers): { answers: Answers; filled: string[] } {
  const out = { ...a };
  const filled: string[] = [];
  for (const [k, v] of Object.entries(fill)) {
    if (!v.trim() || (out[k] ?? "").trim()) continue;
    out[k] = v.trim();
    filled.push(k);
  }
  return { answers: out, filled };
}
