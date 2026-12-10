-- Saved AI options (Carter's note on review #500, Dec 10): every option the AI suggests is kept,
-- per world and per "spot" (what was asked, about whom), so asking the same thing again shows the
-- earlier options first instead of a whole new set. DM only.
create table if not exists public.ai_options (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  spot text not null check (char_length(spot) between 1 and 400),
  text text not null check (char_length(text) between 1 and 4000),
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ai_options_spot_idx on public.ai_options (world_id, spot, created_at desc);

alter table public.ai_options enable row level security;
drop policy if exists ai_options_dm on public.ai_options;
create policy ai_options_dm on public.ai_options for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));
revoke all on public.ai_options from anon;
grant select, insert, update, delete on public.ai_options to authenticated;
