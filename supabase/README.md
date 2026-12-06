# Database

- Project: `dm-tool` (Supabase Free).
- `migrations/` · applied in order. Regenerate `src/lib/supabase/types.ts` after each one.
- `tests/visibility.sql` · RLS security test. Run it in the SQL editor (or via the Supabase MCP); every row must show `pass = true`. It rolls back, so it leaves no data.

## Test user
`e2e-dm@dmtool.test` exists for Playwright signed-in tests. Its password lives only in `.env.local` and the optional `E2E_PASSWORD` repo secret.

## Rules content (WS-12)
- `migrations/20261202040000_rules_content.sql` · `content_sources` + `compendium_entries` + `search_compendium()`. See ADR 0005.
- `seed/srd_2024.sql` · loads the 2024 SRD (1,232 entries). The database downloads the data itself, so run it in the SQL editor. Re-runnable.
- `tests/compendium.sql` · 18 checks: counts, search, read-only SRD, owner-only private content, no anon access. Rolls back.

## Sign-in email template

Needs custom SMTP first (Supabase won't let you edit templates on its built-in
email). Then Supabase dashboard > Authentication > Emails > Magic Link, and set
`EMAIL_CODE_SIGN_IN=on` in Vercel.
Subject: `DM Tool sign-in code {{ .Token }}`
Body: `supabase/templates/magic-link.html`.

The code in the subject makes every email unique, so Gmail doesn't fold a new
one into the old thread and hide it as "trimmed content". The code also lets
you sign in on a device other than the one that opened the email.
