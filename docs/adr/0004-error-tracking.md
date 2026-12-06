# ADR 0004 · Error tracking

- Status: Accepted (2026-12-02)
- Closes: T-00.08.03

## Decision
Use Vercel's built-in runtime logs and error view (free on Hobby) instead of Sentry for now. Claude reads them through the Vercel connector. Server errors show Carter a short code (`digest`) that matches the log line.

Uptime: a daily Vercel cron calls `/api/keepalive`, which also keeps free Supabase from pausing.

## Revisit
Add Sentry's free tier if client-side errors start going unseen.
