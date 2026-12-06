-- M4 maps and assets: asset library (F-09.01), battle maps (F-08.03), fog state (F-08.04).
-- Everything here is DM-only. The TV display gets player-safe frames from the DM's own
-- browser (ADR 0008), so no table here is readable by players or anon.
-- Files live in the private Storage bucket "assets" under "<world_id>/...".

-- Assets ---------------------------------------------------------------------
create table public.assets (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  kind text not null check (kind in ('image', 'pdf', 'audio', 'other')),
  name text not null check (length(name) between 1 and 200),
  -- Storage object path in bucket "assets"; must start with the world id.
  path text not null unique check (length(path) <= 400),
  thumb_path text check (length(thumb_path) <= 400),
  mime text not null check (length(mime) <= 100),
  bytes bigint not null check (bytes between 0 and 52428800),
  width int check (width between 1 and 30000),
  height int check (height between 1 and 30000),
  folder text not null default '' check (length(folder) <= 120),
  tags text[] not null default '{}',
  license text not null default '' check (length(license) <= 300),
  source text not null default '' check (length(source) <= 500),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assets_path_world check (split_part(path, '/', 1) = world_id::text),
  constraint assets_thumb_world check (thumb_path is null or split_part(thumb_path, '/', 1) = world_id::text)
);
create index assets_world_idx on public.assets (world_id, created_at desc);
create index assets_tags_idx on public.assets using gin (tags);

-- Asset ↔ entity links: portrait, token, map, handout, ambience.
create table public.asset_links (
  asset_id uuid not null references public.assets (id) on delete cascade,
  entity_id uuid not null references public.entities (id) on delete cascade,
  world_id uuid not null references public.worlds (id) on delete cascade,
  role text not null default 'other'
    check (role in ('portrait', 'token', 'map', 'handout', 'ambience', 'other')),
  created_at timestamptz not null default now(),
  primary key (asset_id, entity_id, role)
);
create index asset_links_entity_idx on public.asset_links (entity_id);

create function private.asset_links_world_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.world_id <> (select world_id from public.assets where id = new.asset_id)
     or new.world_id <> (select world_id from public.entities where id = new.entity_id) then
    raise exception 'asset_links must stay inside one world';
  end if;
  return new;
end;
$$;
create trigger asset_links_world_check before insert or update on public.asset_links
  for each row execute function private.asset_links_world_check();

-- Maps -----------------------------------------------------------------------
create table public.maps (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  kind text not null default 'battle' check (kind in ('battle', 'world')),
  name text not null check (length(name) between 1 and 200),
  asset_id uuid references public.assets (id) on delete set null,
  -- { type: 'square'|'hex'|'none', size, offsetX, offsetY, feet, color, opacity }
  grid jsonb not null default '{}'::jsonb,
  tags text[] not null default '{}',
  notes text not null default '' check (length(notes) <= 4000),
  -- World maps (F-08.01): pins, regions, routes and the party marker. Each has a visibility;
  -- a future player view must filter these on the server.
  features jsonb not null default '[]'::jsonb check (jsonb_typeof(features) = 'array'),
  location_id uuid references public.entities (id) on delete set null,
  encounter_id uuid references public.entities (id) on delete set null,
  parent_id uuid references public.maps (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index maps_world_idx on public.maps (world_id, updated_at desc);
create index maps_tags_idx on public.maps using gin (tags);

-- Tokens, fog and drawings. One row per map per session; session_id null = the map's
-- working copy used in prep (T-08.04.05).
create table public.map_states (
  id uuid primary key default gen_random_uuid(),
  map_id uuid not null references public.maps (id) on delete cascade,
  world_id uuid not null references public.worlds (id) on delete cascade,
  session_id uuid references public.sessions (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint map_states_one unique nulls not distinct (map_id, session_id)
);

create function private.maps_world_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'maps' then
    if new.asset_id is not null
       and new.world_id <> (select world_id from public.assets where id = new.asset_id) then
      raise exception 'maps.asset_id must belong to the same world';
    end if;
    if new.parent_id is not null
       and new.world_id <> (select world_id from public.maps where id = new.parent_id) then
      raise exception 'maps.parent_id must belong to the same world';
    end if;
    if (new.location_id is not null
        and new.world_id <> (select world_id from public.entities where id = new.location_id))
       or (new.encounter_id is not null
        and new.world_id <> (select world_id from public.entities where id = new.encounter_id)) then
      raise exception 'maps entity links must belong to the same world';
    end if;
  else
    if new.world_id <> (select world_id from public.maps where id = new.map_id) then
      raise exception 'map_states.world_id must match its map';
    end if;
    if new.session_id is not null and new.world_id <> (
      select c.world_id from public.sessions s join public.campaigns c on c.id = s.campaign_id
      where s.id = new.session_id) then
      raise exception 'map_states.session_id must belong to the same world';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger maps_world_check before insert or update on public.maps
  for each row execute function private.maps_world_check();
create trigger map_states_world_check before insert or update on public.map_states
  for each row execute function private.maps_world_check();
create trigger assets_touch before update on public.assets
  for each row execute function private.touch_updated_at();

-- RLS ------------------------------------------------------------------------
alter table public.assets enable row level security;
alter table public.asset_links enable row level security;
alter table public.maps enable row level security;
alter table public.map_states enable row level security;

create policy assets_dm on public.assets for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));
create policy asset_links_dm on public.asset_links for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));
create policy maps_dm on public.maps for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));
create policy map_states_dm on public.map_states for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));

revoke all on public.assets, public.asset_links, public.maps, public.map_states from anon;
grant select, insert, update, delete on public.assets, public.asset_links, public.maps,
  public.map_states to authenticated;

-- Storage --------------------------------------------------------------------
-- Private bucket. 50 MB is the Supabase Free per-file cap; the app converts images to
-- WebP and caps them well below it (F-09.01.02). Free tier total is 1 GB per project.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('assets', 'assets', false, 52428800, array[
  'image/webp', 'image/png', 'image/jpeg', 'image/gif', 'image/avif', 'image/svg+xml',
  'application/pdf', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/webm', 'audio/mp4'])
on conflict (id) do nothing;

-- "<world_id>/..." → that world's DM. Bad first segments never match (no cast errors).
create function private.storage_world_dm(object_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  first text := split_part(object_name, '/', 1);
begin
  if first !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return private.is_world_dm(first::uuid);
end;
$$;
revoke all on function private.storage_world_dm from public;
grant execute on function private.storage_world_dm to authenticated;

create policy assets_bucket_select on storage.objects for select to authenticated
  using (bucket_id = 'assets' and private.storage_world_dm(name));
create policy assets_bucket_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'assets' and private.storage_world_dm(name));
create policy assets_bucket_update on storage.objects for update to authenticated
  using (bucket_id = 'assets' and private.storage_world_dm(name))
  with check (bucket_id = 'assets' and private.storage_world_dm(name));
create policy assets_bucket_delete on storage.objects for delete to authenticated
  using (bucket_id = 'assets' and private.storage_world_dm(name));

-- Storage meter (T-09.01.05): bytes used by the signed-in DM's assets across all worlds.
create function public.asset_usage() returns table (bytes bigint, files bigint)
language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(a.bytes), 0)::bigint, count(*)::bigint from public.assets a
$$;
revoke all on function public.asset_usage from public, anon;
grant execute on function public.asset_usage to authenticated;

-- Handouts (F-09.03) ---------------------------------------------------------------
-- Letters, wanted posters, newspapers, journal pages or a plain image, meant for players
-- once revealed. Until then they are DM-only like everything else here.
create table public.handouts (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  title text not null default '' check (length(title) <= 200),
  style text not null default 'letter' check (style in ('letter', 'wanted', 'newspaper', 'journal', 'image')),
  body text not null default '' check (length(body) <= 8000),
  asset_id uuid references public.assets (id) on delete set null,
  -- A clue or secret this handout delivers; revealing it marks the clue found.
  clue_id uuid references public.entities (id) on delete set null,
  revealed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index handouts_world_idx on public.handouts (world_id, updated_at desc);

create function private.handouts_world_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.asset_id is not null and new.world_id <> (select world_id from public.assets where id = new.asset_id))
     or (new.clue_id is not null and new.world_id <> (select world_id from public.entities where id = new.clue_id)) then
    raise exception 'handouts must stay inside one world';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger handouts_world_check before insert or update on public.handouts
  for each row execute function private.handouts_world_check();

alter table public.handouts enable row level security;
create policy handouts_dm on public.handouts for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));
revoke all on public.handouts from anon;
grant select, insert, update, delete on public.handouts to authenticated;
