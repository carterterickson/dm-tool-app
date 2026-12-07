-- 3D model requests (Dec 7 2026). The DM and players ask for a 3D model of an entry they know.
-- A guided flow fills `answers`; the DM approves, adds hidden details and the built brief
-- (DM-only table), Claude builds the model in Blender on the DM's Mac, and the web copy comes
-- back as an asset linked to the entry. Players read finished models only for entries they
-- can see in their wiki (ADR 0002: filtered on the server, never hidden in the browser).

create table public.model_requests (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete cascade,
  entity_id uuid references public.entities (id) on delete set null,
  -- The entry's name when the request was made, so the queue still reads if it's archived.
  name text not null check (length(name) between 1 and 200),
  kind text not null check (kind in ('character', 'creature', 'building', 'place', 'artifact')),
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 40000),
  -- waiting: the DM hasn't decided. changes: the DM asked the requester for more.
  status text not null default 'waiting'
    check (status in ('waiting', 'changes', 'approved', 'building', 'done', 'declined')),
  -- The DM's word to the requester (why changes or declined). Players see it.
  dm_note text not null default '' check (length(dm_note) <= 2000),
  build_order int check (build_order between 0 and 100000),
  author_id uuid default auth.uid() references auth.users (id) on delete set null,
  author_name text not null default '' check (length(author_name) <= 80),
  model_asset_id uuid references public.assets (id) on delete set null,
  render_asset_id uuid references public.assets (id) on delete set null,
  decided_at timestamptz,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index model_requests_world_idx on public.model_requests (world_id, status, build_order, created_at);
create index model_requests_entity_idx on public.model_requests (entity_id);
create index model_requests_author_idx on public.model_requests (author_id, campaign_id);

-- DM-only: hidden details and the brief as approved (it includes the hidden details).
create table public.model_request_secrets (
  request_id uuid primary key references public.model_requests (id) on delete cascade,
  world_id uuid not null references public.worlds (id) on delete cascade,
  hidden text not null default '' check (length(hidden) <= 4000),
  brief text not null default '' check (length(brief) <= 60000),
  updated_at timestamptz not null default now()
);

-- True when the signed-in player can see this entry in the campaign's wiki (mirrors
-- player_wiki). `looks`: the tier also shows what it looks like (not hidden, not name-only).
-- A player always knows their own PC.
create function private.entry_known(p_entity uuid, p_campaign uuid, p_looks boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.pc_players p
      where p.entity_id = p_entity and p.campaign_id = p_campaign and p.user_id = (select auth.uid())
    )
    or exists (
      select 1
      from public.entities e
      join public.campaigns c on c.id = p_campaign and c.world_id = e.world_id
      join public.campaign_members m on m.campaign_id = c.id and m.user_id = (select auth.uid())
      left join public.entity_campaign_state s on s.entity_id = e.id and s.campaign_id = c.id
      where e.id = p_entity
        and e.archived_at is null
        and e.type <> 'inbox'
        and (e.campaign_id is null or e.campaign_id = c.id)
        and coalesce(s.tier, 'full') <> 'hidden'
        and (not p_looks or coalesce(s.tier, 'full') <> 'name')
        and (
          e.visibility in ('party', 'public')
          or (e.visibility = 'players' and (select auth.uid()) = any (e.visible_to))
          or coalesce(s.revealed, false)
        )
    );
$$;
revoke all on function private.entry_known from public;
grant execute on function private.entry_known to authenticated;

-- Players can only ask: whatever they send, the row stays a waiting request under their own
-- name, for an entry they know. The DM's writes pass through.
create function private.model_requests_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  dm boolean;
begin
  if tg_op = 'UPDATE' and (new.world_id <> old.world_id or new.campaign_id is distinct from old.campaign_id) then
    raise exception 'model_requests world and campaign cannot change';
  end if;
  if new.campaign_id is not null then
    select c.world_id into new.world_id from public.campaigns c where c.id = new.campaign_id;
  end if;
  dm := private.is_world_dm(new.world_id);
  if not dm then
    if new.campaign_id is null or not private.is_campaign_member(new.campaign_id) then
      raise exception 'not allowed';
    end if;
    if new.entity_id is null or not private.entry_known(new.entity_id, new.campaign_id, false) then
      raise exception 'You can only ask for things in your wiki';
    end if;
    new.author_id := (select auth.uid());
    new.status := 'waiting';
    if tg_op = 'INSERT' then
      new.dm_note := '';
      new.build_order := null;
      new.model_asset_id := null;
      new.render_asset_id := null;
      new.decided_at := null;
      new.done_at := null;
    else
      new.dm_note := old.dm_note;
      new.build_order := old.build_order;
      new.model_asset_id := old.model_asset_id;
      new.render_asset_id := old.render_asset_id;
      new.decided_at := old.decided_at;
      new.done_at := old.done_at;
      new.entity_id := old.entity_id;
    end if;
  end if;
  if new.entity_id is not null and not exists (
    select 1 from public.entities e where e.id = new.entity_id and e.world_id = new.world_id
  ) then
    raise exception 'model_requests.entity_id must be in the same world';
  end if;
  if tg_op = 'INSERT' or new.author_id is distinct from old.author_id then
    new.author_name := coalesce(
      (select nullif(p.display_name, '') from public.profiles p where p.id = new.author_id),
      nullif(new.author_name, ''),
      'Someone'
    );
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger model_requests_guard before insert or update on public.model_requests
  for each row execute function private.model_requests_guard();

create function private.model_request_secrets_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select r.world_id into new.world_id from public.model_requests r where r.id = new.request_id;
  new.updated_at := now();
  return new;
end;
$$;
create trigger model_request_secrets_guard before insert or update on public.model_request_secrets
  for each row execute function private.model_request_secrets_guard();

-- RLS ------------------------------------------------------------------------------
alter table public.model_requests enable row level security;
alter table public.model_request_secrets enable row level security;

create policy model_requests_dm on public.model_requests for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));
create policy model_requests_author_select on public.model_requests for select to authenticated
  using (author_id = (select auth.uid()) and campaign_id is not null and private.is_campaign_member(campaign_id));
create policy model_requests_author_insert on public.model_requests for insert to authenticated
  with check (author_id = (select auth.uid()) and campaign_id is not null and private.is_campaign_member(campaign_id));
-- A player may edit or withdraw a request until the DM approves it.
create policy model_requests_author_update on public.model_requests for update to authenticated
  using (author_id = (select auth.uid()) and status in ('waiting', 'changes') and private.is_campaign_member(campaign_id))
  with check (author_id = (select auth.uid()) and private.is_campaign_member(campaign_id));
create policy model_requests_author_delete on public.model_requests for delete to authenticated
  using (author_id = (select auth.uid()) and status in ('waiting', 'changes') and private.is_campaign_member(campaign_id));

create policy model_request_secrets_dm on public.model_request_secrets for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));

revoke all on public.model_requests, public.model_request_secrets from anon;
grant select, insert, update, delete on public.model_requests, public.model_request_secrets to authenticated;

-- Finished models a player may see: done, for entries they can see the look of. -----------
create function public.player_models(p_campaign uuid)
returns table (entity_id uuid, name text, model_path text, render_path text, done_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select distinct on (r.entity_id) r.entity_id, r.name, ma.path, ra.path, r.done_at
  from public.model_requests r
  join public.campaigns c on c.id = p_campaign and c.world_id = r.world_id
  join public.assets ma on ma.id = r.model_asset_id
  left join public.assets ra on ra.id = r.render_asset_id
  where r.status = 'done'
    and r.entity_id is not null
    and (r.campaign_id is null or r.campaign_id = p_campaign)
    and private.is_campaign_member(p_campaign)
    and private.entry_known(r.entity_id, p_campaign, true)
  order by r.entity_id, r.done_at desc nulls last;
$$;
revoke all on function public.player_models from public, anon;
grant execute on function public.player_models to authenticated;

-- A finished model's files are readable by players who may see that model.
create function private.model_file_visible(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.model_requests r
    join public.assets a on a.id in (r.model_asset_id, r.render_asset_id)
    join public.campaigns c on c.world_id = r.world_id
    join public.campaign_members m on m.campaign_id = c.id and m.user_id = (select auth.uid())
    where a.path = object_name
      and r.status = 'done'
      and r.entity_id is not null
      and (r.campaign_id is null or r.campaign_id = c.id)
      and private.entry_known(r.entity_id, c.id, true)
  );
$$;
revoke all on function private.model_file_visible from public;
grant execute on function private.model_file_visible to authenticated;

create policy assets_bucket_player_model_select on storage.objects for select to authenticated
  using (bucket_id = 'assets' and private.model_file_visible(name));

-- The assets bucket takes web 3D models (.glb).
update storage.buckets
set allowed_mime_types = array_append(allowed_mime_types, 'model/gltf-binary')
where id = 'assets' and not ('model/gltf-binary' = any (allowed_mime_types));
