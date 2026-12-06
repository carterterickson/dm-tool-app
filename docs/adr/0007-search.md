# ADR 0007 · Search

- Status: Accepted (2026-12-02)
- Closes: T-00.01.03, T-00.03.04

## Decision
Two searches, one box:

1. **Lore** (a world's entries) is searched in the browser. The page loads a small index (id, name, type, aliases, tags, summary, status) once and scores it in `src/features/lore/search.ts`: exact, then prefix, then word prefix, then one-typo matches, with aliases and tags counted. A world of a few thousand entries is well under 1 MB, so results are instant and work offline.
2. **Rules** (the compendium) are searched on the server through the `search_compendium` RPC, which uses `pg_trgm` (added in PR #4's migration).

## Why not MiniSearch or Postgres full-text for lore
- The custom scorer is about 80 lines with no dependency, and tuning for names and aliases matters more than stemming.
- Server search would add a round trip per keystroke at the table.

## Revisit
If a world passes about 5,000 entries or search needs to reach note bodies.
