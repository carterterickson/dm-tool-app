-- Tripo generations (Dec 8 2026). The DM sends an approved 3D request to Tripo from the app.
-- Every try is logged here: who, when, preset, cost, Tripo's task id and what came back.
-- DM-only: players never see prompts, costs or the log (ADR 0002: filtered by RLS).

create table public.model_generations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.model_requests (id) on delete cascade,
  world_id uuid not null references public.worlds (id) on delete cascade,
  -- studio: the DM's Tripo Studio plan credits. api: the separate Tripo API balance.
  provider text not null check (provider in ('studio', 'api')),
  preset text not null check (preset in ('draft', 'good', 'best')),
  model_version text not null check (length(model_version) <= 60),
  source text not null check (source in ('text', 'image')),
  prompt text not null check (length(prompt) <= 2000),
  negative text not null default '' check (length(negative) <= 500),
  credits_estimate numeric(8, 2) not null check (credits_estimate >= 0),
  -- What Tripo reports once the task ends. 0 for failed tries (Tripo refunds them).
  credits_used numeric(8, 2) check (credits_used >= 0),
  task_id text check (length(task_id) <= 120),
  status text not null default 'sending'
    check (status in ('sending', 'queued', 'running', 'saving', 'done', 'failed', 'cancelled', 'expired')),
  progress int not null default 0 check (progress between 0 and 100),
  error text not null default '' check (length(error) <= 2000),
  model_asset_id uuid references public.assets (id) on delete set null,
  render_asset_id uuid references public.assets (id) on delete set null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_by_name text not null default '' check (length(created_by_name) <= 80),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index model_generations_request_idx on public.model_generations (request_id, created_at desc);
create index model_generations_world_idx on public.model_generations (world_id, created_at desc);
create unique index model_generations_task_idx on public.model_generations (task_id) where task_id is not null;

create function private.model_generations_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select r.world_id into new.world_id from public.model_requests r where r.id = new.request_id;
  if new.world_id is null then
    raise exception 'model_generations.request_id not found';
  end if;
  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
    new.created_by_name := coalesce(
      (select nullif(p.display_name, '') from public.profiles p where p.id = new.created_by),
      'DM'
    );
  else
    new.created_by := old.created_by;
    new.created_by_name := old.created_by_name;
    new.created_at := old.created_at;
    new.request_id := old.request_id;
  end if;
  return new;
end;
$$;
create trigger model_generations_guard before insert or update on public.model_generations
  for each row execute function private.model_generations_guard();

alter table public.model_generations enable row level security;
create policy model_generations_dm on public.model_generations for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));
revoke all on public.model_generations from anon;
grant select, insert, update, delete on public.model_generations to authenticated;

-- The DM's Tripo Studio sign-in (OAuth). One row per person; only that person can read it.
-- `tokens` is sealed on the server with TRIPO_SECRET (AES-GCM) before it is stored.
create table public.tripo_connections (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- The OAuth client this app registered with Tripo, and the callback it registered.
  client_id text not null check (length(client_id) <= 200),
  redirect_uri text not null check (length(redirect_uri) <= 500),
  tokens text not null default '' check (length(tokens) <= 20000),
  expires_at timestamptz,
  connected_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.tripo_connections enable row level security;
create policy tripo_connections_own on public.tripo_connections for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.tripo_connections from anon;
grant select, insert, update, delete on public.tripo_connections to authenticated;
