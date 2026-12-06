# ADR 0006 · Lore editor

- Status: Accepted (2026-12-02)
- Closes: T-00.01.02

## Decision
Lore, prep items and notes are plain Markdown in a textarea. Links to other entries are written as `@[Name](uuid)`; typing `@` opens an autocomplete that can also create a stub NPC or place. Inline dice use `[[1d20+5]]`.

A small renderer in `src/lib/markdown.tsx` turns the text into React elements (no `dangerouslySetInnerHTML`), so pasted HTML cannot run. Links are stored again in `entity_links` on save, which powers backlinks; links found in DM-only text are marked `dm_only`.

## Why not a rich-text editor (Tiptap, Lexical)
- Works on a phone keyboard with no toolbar and no extra bundle.
- Text stays readable and searchable in Postgres and in exports.
- A rich editor can be added later on top of the same stored Markdown.

## Revisit
If Carter wants tables, images inline, or WYSIWYG formatting.
