-- M5 part 2: shared recaps (F-10.03.01), handouts for players (F-10.03.02) and live phone
-- screens (F-10.09). Builds on M2 (sessions.recap_shared_at) and M4 (assets, TV frames).
-- Players still never read DM tables directly: recaps and handouts come through functions,
-- live frames are player-safe by construction (ADR 0008) and travel through a private
-- Realtime channel and a private Storage bucket that only campaign members can read.

-- Shared recaps ----------------------------------------------------------------------
create or replace function public.player_sessions(p_campaign uuid)
returns table (number int, title text, play_date date, status text, recap text)
language sql stable security definer set search_path = '' as $$
  select s.number, s.title, s.play_date, s.status,
    case when s.recap_shared_at is not null then s.recap else '' end
  from public.sessions s
  where s.campaign_id = p_campaign
    and (private.is_campaign_member(p_campaign) or private.is_campaign_dm(p_campaign))
  order by s.number desc
  limit 100;
$$;

-- Handouts -----------------------------------------------------------------------------
-- One row per reveal: to the whole party (user_id null) or to one player.
create table public.handout_reveals (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  asset_id uuid not null references public.assets (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  caption text not null default '' check (length(caption) <= 300),
  revealed_at timestamptz not null default now(),
  unique nulls not distinct (campaign_id, asset_id, user_id)
);
create index handout_reveals_campaign_idx on public.handout_reveals (campaign_id, revealed_at desc);

create function private.handout_reveals_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select world_id from public.assets where id = new.asset_id)
     <> (select world_id from public.campaigns where id = new.campaign_id) then
    raise exception 'handout must belong to the campaign''s world';
  end if;
  if new.user_id is not null and not exists (
    select 1 from public.campaign_members where campaign_id = new.campaign_id and user_id = new.user_id
  ) then
    raise exception 'handout_reveals.user_id must be a member of the campaign';
  end if;
  return new;
end;
$$;
create trigger handout_reveals_check before insert or update on public.handout_reveals
  for each row execute function private.handout_reveals_check();

alter table public.handout_reveals enable row level security;
create policy handout_reveals_dm on public.handout_reveals for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));
revoke all on public.handout_reveals from anon;
grant select, insert, update, delete on public.handout_reveals to authenticated;

-- Handouts one player can see in one campaign, newest first.
create function public.player_handouts(p_campaign uuid)
returns table (asset_id uuid, name text, kind text, path text, thumb_path text, caption text,
  just_for_me boolean, revealed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select distinct on (a.id) a.id, a.name, a.kind, a.path, a.thumb_path, r.caption,
    r.user_id is not null, r.revealed_at
  from public.handout_reveals r
  join public.assets a on a.id = r.asset_id
  where r.campaign_id = p_campaign
    and private.is_campaign_member(p_campaign)
    and (r.user_id is null or r.user_id = (select auth.uid()))
  order by a.id, r.revealed_at desc;
$$;

-- A Storage object in "assets" is readable by a player once it is revealed to them.
create function private.handout_visible(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.handout_reveals r
    join public.assets a on a.id = r.asset_id
    join public.campaign_members m on m.campaign_id = r.campaign_id and m.user_id = (select auth.uid())
    where (a.path = object_name or a.thumb_path = object_name)
      and (r.user_id is null or r.user_id = (select auth.uid()))
  );
$$;
revoke all on function private.handout_visible from public;
grant execute on function private.handout_visible to authenticated;

create policy assets_bucket_player_select on storage.objects for select to authenticated
  using (bucket_id = 'assets' and private.handout_visible(name));

-- Live table bucket: pre-fogged map frames for player phones, "<campaign_id>/<file>". --------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('table', 'table', false, 5242880, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

create function private.uuid_or_null(t text) returns uuid
language sql immutable set search_path = '' as $$
  select case when t ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then t::uuid end;
$$;

create function private.table_reader(object_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  c uuid := private.uuid_or_null(split_part(object_name, '/', 1));
begin
  return c is not null and (private.is_campaign_member(c) or private.is_campaign_dm(c));
end;
$$;
create function private.table_writer(object_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  c uuid := private.uuid_or_null(split_part(object_name, '/', 1));
begin
  return c is not null and private.is_campaign_dm(c);
end;
$$;
revoke all on function private.uuid_or_null, private.table_reader, private.table_writer from public;
grant execute on function private.uuid_or_null, private.table_reader, private.table_writer to authenticated;

create policy table_bucket_select on storage.objects for select to authenticated
  using (bucket_id = 'table' and private.table_reader(name));
create policy table_bucket_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'table' and private.table_writer(name));
create policy table_bucket_update on storage.objects for update to authenticated
  using (bucket_id = 'table' and private.table_writer(name))
  with check (bucket_id = 'table' and private.table_writer(name));
create policy table_bucket_delete on storage.objects for delete to authenticated
  using (bucket_id = 'table' and private.table_writer(name));

-- Realtime topics -----------------------------------------------------------------------
--   play:<campaign_id>            whole table: the DM sends, members listen.
--   play:<campaign_id>:<user_id>  one player's phone: the DM sends, that player listens.
create function private.play_topic_ok(topic text, sending boolean) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  parts text[] := string_to_array(topic, ':');
  c uuid;
  u uuid;
begin
  if parts[1] is distinct from 'play' or array_length(parts, 1) not in (2, 3) then return false; end if;
  c := private.uuid_or_null(parts[2]);
  if c is null then return false; end if;
  if sending then return private.is_campaign_dm(c); end if;
  if array_length(parts, 1) = 3 then
    u := private.uuid_or_null(parts[3]);
    return u is not null and (
      (u = (select auth.uid()) and private.is_campaign_member(c)) or private.is_campaign_dm(c));
  end if;
  return private.is_campaign_member(c) or private.is_campaign_dm(c);
end;
$$;
revoke all on function private.play_topic_ok from public;
grant execute on function private.play_topic_ok to authenticated;

-- realtime.messages exists only on Supabase (not in the local test database).
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute $p$create policy play_receive on realtime.messages for select to authenticated
      using (realtime.messages.extension = 'broadcast' and private.play_topic_ok((select realtime.topic()), false))$p$;
    execute $p$create policy play_send on realtime.messages for insert to authenticated
      with check (realtime.messages.extension = 'broadcast' and private.play_topic_ok((select realtime.topic()), true))$p$;
  end if;
end;
$$;

grant execute on function public.player_handouts to authenticated;
revoke all on function public.player_handouts from public, anon;

-- Last thing shown at the table, so a phone that joins late catches up (F-10.09). The relay in
-- the DM's browser writes it; scenes are player-safe by construction (ADR 0008).
create table public.table_live (
  campaign_id uuid primary key references public.campaigns (id) on delete cascade,
  scene jsonb not null default '{}'::jsonb,
  initiative jsonb not null default '{}'::jsonb,
  frame jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.table_live enable row level security;
create policy table_live_dm on public.table_live for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));
create policy table_live_member_select on public.table_live for select to authenticated
  using (private.is_campaign_member(campaign_id));
revoke all on public.table_live from anon;
grant select, insert, update, delete on public.table_live to authenticated;

-- Nudges reach a phone live (RLS still decides who receives each row).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    execute 'alter publication supabase_realtime add table public.player_nudges';
  end if;
end;
$$;
