-- M0 core schema: profiles, worlds, campaigns, members, entities, DM secrets.
-- Visibility is enforced here with RLS, never in the browser (ADR 0002).

create schema if not exists private;

create type public.member_role as enum ('owner', 'co_dm', 'player', 'viewer');
create type public.visibility as enum ('dm', 'party', 'players', 'public');

-- Profiles ---------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  theme text not null default 'system' check (theme in ('system', 'light', 'dark', 'table')),
  default_world_id uuid,
  created_at timestamptz not null default now()
);

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(split_part(new.email, '@', 1), ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Worlds and campaigns -----------------------------------------------------
create table public.worlds (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  summary text not null default '',
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index worlds_owner_idx on public.worlds (owner_id);

alter table public.profiles
  add constraint profiles_default_world_fk
  foreign key (default_world_id) references public.worlds (id) on delete set null;

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  summary text not null default '',
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index campaigns_world_idx on public.campaigns (world_id);

create table public.campaign_members (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  primary key (campaign_id, user_id)
);
create index campaign_members_user_idx on public.campaign_members (user_id);

-- Access helpers (security definer, private schema, so RLS can call them without recursion)
create function private.is_world_dm(w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.worlds where id = w and owner_id = (select auth.uid()))
      or exists (
        select 1 from public.campaign_members m
        join public.campaigns c on c.id = m.campaign_id
        where c.world_id = w and m.user_id = (select auth.uid()) and m.role in ('owner', 'co_dm')
      );
$$;

create function private.is_world_member(w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.campaign_members m
    join public.campaigns c on c.id = m.campaign_id
    where c.world_id = w and m.user_id = (select auth.uid())
  );
$$;

create function private.is_campaign_dm(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.campaigns c where c.id = cid and private.is_world_dm(c.world_id));
$$;

create function private.is_campaign_member(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.campaign_members where campaign_id = cid and user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_world_dm, private.is_world_member,
  private.is_campaign_dm, private.is_campaign_member from public;
grant usage on schema private to authenticated;
grant execute on function private.is_world_dm, private.is_world_member,
  private.is_campaign_dm, private.is_campaign_member to authenticated;

-- Entities (NPCs, places, factions, items...) ------------------------------
create table public.entities (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  type text not null,
  name text not null check (length(name) between 1 and 200),
  -- Player-safe content only. DM-only notes live in entity_secrets.
  body jsonb not null default '{}'::jsonb,
  visibility public.visibility not null default 'dm',
  visible_to uuid[] not null default '{}',
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index entities_world_idx on public.entities (world_id);

create table public.entity_secrets (
  entity_id uuid primary key references public.entities (id) on delete cascade,
  world_id uuid not null references public.worlds (id) on delete cascade,
  body jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index entity_secrets_world_idx on public.entity_secrets (world_id);

create table public.entity_campaign_state (
  entity_id uuid not null references public.entities (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  revealed boolean not null default false,
  status text not null default '',
  primary key (entity_id, campaign_id)
);
create index entity_campaign_state_campaign_idx on public.entity_campaign_state (campaign_id);

-- RLS -------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.worlds enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_members enable row level security;
alter table public.entities enable row level security;
alter table public.entity_secrets enable row level security;
alter table public.entity_campaign_state enable row level security;

create policy profiles_self_select on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy worlds_select on public.worlds for select to authenticated
  using (owner_id = (select auth.uid()) or private.is_world_member(id));
create policy worlds_insert on public.worlds for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy worlds_update on public.worlds for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy worlds_delete on public.worlds for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy campaigns_select on public.campaigns for select to authenticated
  using (private.is_world_dm(world_id) or private.is_campaign_member(id));
create policy campaigns_write on public.campaigns for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));

create policy members_select on public.campaign_members for select to authenticated
  using (user_id = (select auth.uid()) or private.is_campaign_dm(campaign_id));
create policy members_write on public.campaign_members for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));

create policy entities_dm on public.entities for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));
create policy entities_player_select on public.entities for select to authenticated
  using (
    private.is_world_member(world_id) and (
      visibility in ('party', 'public')
      or (visibility = 'players' and (select auth.uid()) = any (visible_to))
    )
  );

create policy secrets_dm_only on public.entity_secrets for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));

create policy ecs_dm on public.entity_campaign_state for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));
create policy ecs_player_select on public.entity_campaign_state for select to authenticated
  using (private.is_campaign_member(campaign_id) and revealed);

-- Keep secrets' world_id in step with its entity.
create function private.secrets_world_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.world_id <> (select world_id from public.entities where id = new.entity_id) then
    raise exception 'entity_secrets.world_id must match its entity';
  end if;
  return new;
end;
$$;
create trigger entity_secrets_world_check before insert or update on public.entity_secrets
  for each row execute function private.secrets_world_check();

-- Anonymous users get nothing.
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
