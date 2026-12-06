-- "Not duplicates" on Possible duplicates (Carter, Dec 2 review #105): a pair the DM says are
-- different entries stops showing. Stored once per pair, smaller id first. DM only.
-- ("Related, not duplicates" also adds a row to public.relationships.)
create table if not exists public.duplicate_dismissals (
  world_id uuid not null references public.worlds (id) on delete cascade,
  a_id uuid not null references public.entities (id) on delete cascade,
  b_id uuid not null references public.entities (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (a_id, b_id),
  check (a_id < b_id)
);
create index if not exists duplicate_dismissals_world_idx on public.duplicate_dismissals (world_id);

alter table public.duplicate_dismissals enable row level security;
drop policy if exists duplicate_dismissals_dm on public.duplicate_dismissals;
create policy duplicate_dismissals_dm on public.duplicate_dismissals for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));
revoke all on public.duplicate_dismissals from anon;
grant select, insert, delete on public.duplicate_dismissals to authenticated;
