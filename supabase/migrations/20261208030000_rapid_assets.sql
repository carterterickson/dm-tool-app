-- Rapid Assets as a second 3D service (Dec 8 2026). The DM picks Tripo or Rapid Assets per try;
-- every try still lands in model_generations, now with provider 'rapid' and its own presets.

alter table public.model_generations drop constraint if exists model_generations_provider_check;
alter table public.model_generations add constraint model_generations_provider_check
  check (provider in ('studio', 'api', 'rapid'));
alter table public.model_generations drop constraint if exists model_generations_preset_check;
alter table public.model_generations add constraint model_generations_preset_check
  check (preset in ('draft', 'good', 'best', 'standard', 'high'));

-- The DM's Rapid Assets sign-in (OAuth). Same shape and rules as tripo_connections:
-- one row per person, only that person can read it, tokens sealed on the server.
create table if not exists public.rapid_connections (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  client_id text not null check (length(client_id) <= 200),
  redirect_uri text not null check (length(redirect_uri) <= 500),
  tokens text not null default '' check (length(tokens) <= 20000),
  expires_at timestamptz,
  connected_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.rapid_connections enable row level security;
drop policy if exists rapid_connections_own on public.rapid_connections;
create policy rapid_connections_own on public.rapid_connections for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.rapid_connections from anon;
grant select, insert, update, delete on public.rapid_connections to authenticated;

