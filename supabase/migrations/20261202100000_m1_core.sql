-- M1 table-ready core: lore library fields, links, sessions, session log, combats.
-- Everything new is DM-only for now; the player view arrives in M5 (WS-10).
-- Visibility stays on the server: player-safe text in entities, DM-only text in entity_secrets.

-- Lore library ---------------------------------------------------------------
alter table public.entities
  add column aliases text[] not null default '{}',
  add column summary text not null default '' check (length(summary) <= 500),
  add column tags text[] not null default '{}',
  add column status text not null default '',
  -- Template fields (player-safe). DM-only fields live in entity_secrets.body -> 'fields'.
  add column fields jsonb not null default '{}'::jsonb,
  -- Places inside places; also "where is this NPC".
  add column parent_id uuid references public.entities (id) on delete set null,
  -- Threads, secrets, clues and PCs belong to one campaign; lore is world-wide (null).
  add column campaign_id uuid references public.campaigns (id) on delete cascade,
  add column archived_at timestamptz,
  add constraint entities_type_check check (type ~ '^[a-z][a-z_]{1,30}$');

create index entities_world_type_idx on public.entities (world_id, type) where archived_at is null;
create index entities_campaign_idx on public.entities (campaign_id) where campaign_id is not null;
create index entities_parent_idx on public.entities (parent_id) where parent_id is not null;
create index entities_tags_idx on public.entities using gin (tags);

-- A campaign-scoped entity must sit in a campaign of its own world.
create function private.entities_campaign_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.campaign_id is not null
     and new.world_id <> (select world_id from public.campaigns where id = new.campaign_id) then
    raise exception 'entities.campaign_id must belong to the same world';
  end if;
  if new.parent_id is not null
     and new.world_id <> (select world_id from public.entities where id = new.parent_id) then
    raise exception 'entities.parent_id must belong to the same world';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger entities_campaign_check before insert or update on public.entities
  for each row execute function private.entities_campaign_check();

-- Links written by @-mentions. Rebuilt for a source entity on every save.
-- dm_only marks links that come from DM-only text, so a later player view can drop them.
create table public.entity_links (
  source_id uuid not null references public.entities (id) on delete cascade,
  target_id uuid not null references public.entities (id) on delete cascade,
  world_id uuid not null references public.worlds (id) on delete cascade,
  dm_only boolean not null default true,
  context text not null default '' check (length(context) <= 300),
  primary key (source_id, target_id, dm_only)
);
create index entity_links_target_idx on public.entity_links (target_id);
create index entity_links_world_idx on public.entity_links (world_id);

create function private.links_world_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.world_id <> (select world_id from public.entities where id = new.source_id)
     or new.world_id <> (select world_id from public.entities where id = new.target_id) then
    raise exception 'entity_links must stay inside one world';
  end if;
  return new;
end;
$$;
create trigger entity_links_world_check before insert or update on public.entity_links
  for each row execute function private.links_world_check();

-- Sessions -------------------------------------------------------------------
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  number int not null check (number between 0 and 10000),
  title text not null default '' check (length(title) <= 200),
  status text not null default 'planned'
    check (status in ('planned', 'prepped', 'live', 'played')),
  play_date date,
  in_world_date text not null default '' check (length(in_world_date) <= 120),
  location_id uuid references public.entities (id) on delete set null,
  -- Prep checklist: { sections: [{ key, title, items: [{ id, text, done }] }] }
  prep jsonb not null default '{}'::jsonb,
  recap text not null default '' check (length(recap) <= 20000),
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, number)
);

-- What happened at the table: notes, reveals, rolls, moments, improvised canon.
create table public.session_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  kind text not null check (kind in
    ('note', 'reveal', 'moment', 'roll', 'improvised', 'combat', 'loot', 'thread', 'clue')),
  text text not null default '' check (length(text) <= 4000),
  entity_id uuid references public.entities (id) on delete set null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index session_events_session_idx on public.session_events (session_id, created_at);
create index session_events_entity_idx on public.session_events (entity_id) where entity_id is not null;

-- Combat tracker state. One DM writes it, so the combatant list is one JSON document.
create table public.combats (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  name text not null default 'Combat' check (length(name) <= 120),
  active boolean not null default true,
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index combats_session_idx on public.combats (session_id);

-- Keep campaign_id honest on child rows (RLS checks it).
create function private.session_child_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.campaign_id <> (select campaign_id from public.sessions where id = new.session_id) then
    raise exception '% campaign_id must match its session', tg_table_name;
  end if;
  return new;
end;
$$;
create trigger session_events_check before insert or update on public.session_events
  for each row execute function private.session_child_check();
create trigger combats_check before insert or update on public.combats
  for each row execute function private.session_child_check();

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger sessions_touch before update on public.sessions
  for each row execute function private.touch_updated_at();
create trigger combats_touch before update on public.combats
  for each row execute function private.touch_updated_at();

-- RLS ------------------------------------------------------------------------
alter table public.entity_links enable row level security;
alter table public.sessions enable row level security;
alter table public.session_events enable row level security;
alter table public.combats enable row level security;

create policy links_dm on public.entity_links for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));
create policy sessions_dm on public.sessions for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));
create policy session_events_dm on public.session_events for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));
create policy combats_dm on public.combats for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));

-- Players never see campaign-scoped story rows (threads, secrets, clues) unless the DM
-- shares them, which the existing visibility column already handles.

revoke all on public.entity_links, public.sessions, public.session_events, public.combats from anon;
grant select, insert, update, delete on public.entity_links, public.sessions,
  public.session_events, public.combats to authenticated;

-- Save links for one entity in one call: replace all of its outgoing links.
create function public.set_entity_links(p_source uuid, p_links jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  w uuid;
begin
  select world_id into w from public.entities where id = p_source;
  if w is null or not private.is_world_dm(w) then
    raise exception 'entity not found or not yours';
  end if;
  delete from public.entity_links where source_id = p_source;
  insert into public.entity_links (source_id, target_id, world_id, dm_only, context)
  select p_source, (l ->> 'target')::uuid, w, coalesce((l ->> 'dm_only')::boolean, true),
    left(coalesce(l ->> 'context', ''), 300)
  from jsonb_array_elements(coalesce(p_links, '[]'::jsonb)) l
  where (l ->> 'target')::uuid <> p_source
    and exists (select 1 from public.entities e where e.id = (l ->> 'target')::uuid and e.world_id = w)
  on conflict do nothing;
end;
$$;
revoke all on function public.set_entity_links from public, anon;
grant execute on function public.set_entity_links to authenticated;
