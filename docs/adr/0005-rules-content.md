# ADR 0005 · Rules content (compendium)

- Status: Accepted (2026-12-02)
- Closes: T-12.01.03, T-12.01.04 · Part of F-12.01

## Decision
- One table, `compendium_entries`, holds every kind of rules content (creature, spell, magic item, equipment, condition, feat, background, species, rule). The full record lives in `data` (jsonb, 5e-bits 2024 shape); a few columns (`cr`, `level`, `rarity`, ...) exist only for filters. One table means one search, one RLS rule and one "copy to homebrew" path. Plan task T-12.01.03 listed separate tables; this replaces that.
- Every entry belongs to a `content_sources` row. Open content (the SRD) has no owner and every signed-in user can read it. Nobody can edit it through the API.
- Homebrew and private imports belong to one user and only that user can read them (RLS). Homebrew starts as a copy (`copied_from`), never an edit of a source row.
- Content from books Carter owns (beyond the SRD) goes only into his private database rows. It is never committed to this repo.
- Search: `search_compendium(q, kinds, max_results)` runs as the caller so RLS applies. Prefix full-text match plus trigram similarity, so "gob" and "firebal" both work.

## Data
SRD 5.2.1 (CC-BY-4.0) from 5e-bits/5e-database, pinned to commit a6212beb. Attribution text is stored in `content_sources.attribution` and must appear on the About page (T-12.01.01).

## Proof
`supabase/tests/compendium.sql` · 18 of 18 checks passed on 2026-12-02. A prefix search over all 1,232 entries ran in under 1 ms.

## Known follow-up
The loader turns on the Postgres `http` extension to download the data. Dropping it afterwards needs a confirmed destructive statement, so it is still installed. Its functions are not exposed through the API. Run `drop extension http;` in the SQL editor to remove it.

## Private book imports (2026-12-02)
Carter's PDFs are low-resolution image scans, so text extraction fails. Pages are rendered to images and read by Claude, then saved with `private.import_creatures(source_key, items)` (migration `20261202050000_import_creatures.sql`, not callable through the API). Each book is its own private `content_sources` row owned by Carter. The source rows and their content live only in the database.
