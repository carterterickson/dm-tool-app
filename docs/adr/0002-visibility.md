# ADR 0002 · Visibility and secrets

- Status: Accepted (2026-12-02)
- Closes: T-00.01.06, decision for F-00.06

## Decision
- Every entity has `visibility`: `dm`, `party`, `players` (with `visible_to` user ids) or `public`.
- DM-only notes about an entity live in a separate table, `entity_secrets`, that only DMs of that world can read or write.
- Postgres row-level security enforces both. The browser never receives what it may not show.
- Access helpers (`private.is_world_dm`, `is_world_member`, ...) live in a schema the API does not expose.

## Proof
`supabase/tests/visibility.sql` runs inside a rolled-back transaction as a DM, a player, an outsider and an anonymous visitor. 11 of 11 checks passed on 2026-12-02.

## Later
Block-level secrets inside rich text (WS-01) will be stored as separate rows or stripped server-side before render, never hidden with CSS.
