import type { Resolver } from "@/lib/markdown";
import { KIND_LABEL, type CompendiumKind } from "@/features/compendium/entry";
import { typeDef } from "./registry";
import type { SearchEntry } from "./search";

type Entry = Pick<SearchEntry, "id" | "name"> &
  Partial<Pick<SearchEntry, "type" | "summary">>;

/**
 * Turns @-mention ids into current names and links. Unknown ids render as missing.
 * When the index carries type and summary, mentions get a hover preview card (T-01.03.02).
 */
export function makeResolver(worldId: string, index: Entry[]): Resolver {
  const byId = new Map(index.map((e) => [e.id, e]));
  return (id) => {
    const e = byId.get(id);
    if (!e) return undefined;
    return {
      name: e.name,
      href: `/w/${worldId}/lore/${id}`,
      ...(e.type
        ? { typeLabel: typeDef(e.type).label, summary: e.summary ?? "" }
        : {}),
    };
  };
}

/** Turns `@[Name](lib:id)` mentions into links to the Library's entry page, with a preview. */
export function libResolver(
  entries: {
    id: string;
    kind: CompendiumKind;
    name: string;
    summary: string;
  }[],
): Resolver {
  const byId = new Map(entries.map((e) => [e.id, e]));
  return (id) => {
    const e = byId.get(id);
    if (!e) return undefined;
    return {
      name: e.name,
      href: `/library/e/${id}`,
      typeLabel: KIND_LABEL[e.kind],
      summary: e.summary,
    };
  };
}
