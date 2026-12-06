# DM Tool

All-in-one tool for a tabletop DM: worldbuilding, prep, live sessions, memory, maps, assets.

@AGENTS.md

## Commands
- `pnpm dev` · local server
- `pnpm lint` · `pnpm typecheck` · `pnpm test` (Vitest) · `pnpm test:e2e` (Playwright, laptop + phone)
- In a cloud sandbox with a preinstalled browser: `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium pnpm test:e2e`

## Where things live
- Plan, feature specs and tracker: `plan/` (IDs `WS-xx`, `F-xx.yy`, `T-xx.yy.zz`; private repo only).
- Decisions: `docs/adr/`.
- Code: `src/app` routes, `src/features/<area>`, shared `src/lib`, `src/components/ui`.

## Rules
- $0 budget: Vercel Hobby and Supabase Free only.
- DM-only content is filtered on the server and by Postgres RLS, never hidden in the browser.
- Check screens in light and dark mode at phone and laptop width.
- A task is done when merged with a test or screenshot as proof.
