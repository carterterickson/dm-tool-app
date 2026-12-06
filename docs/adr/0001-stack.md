# ADR 0001 · Stack

- Status: Accepted (2026-12-02, Carter)
- Closes: T-00.01.01, decision P1

## Decision
Next.js (App Router) + TypeScript (strict) + Tailwind, Supabase (Postgres, Auth, Storage, Realtime), hosted on Vercel. Web app that works on laptop, phone and TV.

## Constraint
Must cost $0. Vercel Hobby and Supabase Free only. Free Supabase pauses a project after 7 days idle, so a daily keep-alive ping runs.

## Why
- Server rendering lets DM-only content be stripped on the server before it reaches a player's device (see the visibility ADR).
- Postgres row-level security enforces visibility in the database itself.
- Carter already runs Supabase projects; one account, one dashboard.
- Auth (magic link, Google), file storage and realtime come in one free service.

## Alternatives considered
- React single-page app + Supabase: simpler offline story, but no server-side secret stripping.
- Neon + Auth.js / Clerk: free, but more pieces to wire and run.
- Firebase: no relational queries; lore links and campaign state are relational.
