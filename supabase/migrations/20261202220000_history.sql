-- Activity history and undo (F-00.09): entity snapshots on save, a 30-day trash, restore.
-- Triggers take the snapshots, so every save path in the app is covered without app changes.
-- Size stays bounded for the free tier: one snapshot per editing burst (10 minutes),
-- at most 30 per entity, and deleted entries leave the trash after 30 days.

create table public.entity_revisions (
  id bigint generated always as identity primary key,
  world_id uuid not null references public.worlds (id) on delete cascade,
  -- No foreign key: a deleted entity's snapshots are its trash entry.
  entity_id uuid not null,
  name text not null,
  type text not null,
  action text not null check (action in ('edit', 'delete')),
  -- The entity row as it was before the change.
  entity jsonb not null,
  -- DM-only notes (entity_secrets.body) as they were.
  secret jsonb,
  -- On delete only: links and per-campaign state, so a restore brings them back.
  links jsonb,
  campaign_state jsonb,
  changed_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index entity_revisions_entity_idx on public.entity_revisions (entity_id, id desc);
create index entity_revisions_world_idx on public.entity_revisions (world_id, action, created_at desc);

alter table public.entity_revisions enable row level security;
create policy entity_revisions_dm_select on public.entity_revisions for select to authenticated
  using (private.is_world_dm(world_id));
revoke all on public.entity_revisions from anon;
grant select on public.entity_revisions to authenticated;

-- Keep the newest 30 snapshots of one entity.
create function private.prune_revisions(e uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.entity_revisions r
  where r.entity_id = e and r.action = 'edit'
    and r.id < (select min(id) from (select id from public.entity_revisions where entity_id = e and action = 'edit' order by id desc limit 30) keep);
$$;

-- Snapshot one entity before a change, unless one was taken in the last 10 minutes.
-- A restore sets app.force_snapshot so it can itself be undone.
create function private.snapshot_entity(e public.entities, s jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('app.force_snapshot', true), '') <> 'on' and exists (
    select 1 from public.entity_revisions
    where entity_id = e.id and action = 'edit' and created_at > now() - interval '10 minutes'
  ) then
    return;
  end if;
  insert into public.entity_revisions (world_id, entity_id, name, type, action, entity, secret)
  values (e.world_id, e.id, e.name, e.type, 'edit', to_jsonb(e), s);
  perform private.prune_revisions(e.id);
end;
$$;

create function private.entities_history() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s jsonb := (select body from public.entity_secrets where entity_id = old.id);
begin
  if tg_op = 'UPDATE' then
    -- Ignore saves that change nothing but the timestamp.
    if (to_jsonb(old) - 'updated_at') = (to_jsonb(new) - 'updated_at') then
      return new;
    end if;
    perform private.snapshot_entity(old, s);
    return new;
  end if;
  -- Delete: keep everything needed to bring it back, and empty the trash of old entries.
  insert into public.entity_revisions (world_id, entity_id, name, type, action, entity, secret, links, campaign_state)
  values (
    old.world_id, old.id, old.name, old.type, 'delete', to_jsonb(old), s,
    (select coalesce(jsonb_agg(to_jsonb(l)), '[]') from public.entity_links l where l.source_id = old.id or l.target_id = old.id),
    (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.entity_campaign_state c where c.entity_id = old.id)
  );
  delete from public.entity_revisions r
  where r.world_id = old.world_id and r.created_at < now() - interval '30 days'
    and not exists (select 1 from public.entities x where x.id = r.entity_id);
  return old;
end;
$$;
create trigger entities_history before update or delete on public.entities
  for each row execute function private.entities_history();

create function private.secrets_history() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  e public.entities;
begin
  if old.body is not distinct from new.body then
    return new;
  end if;
  select * into e from public.entities where id = old.entity_id;
  if found then
    perform private.snapshot_entity(e, old.body);
  end if;
  return new;
end;
$$;
create trigger entity_secrets_history before update on public.entity_secrets
  for each row execute function private.secrets_history();

-- Columns a restore writes back: everything but identity and authorship.
create function private.entity_restore_columns() returns text
language sql stable security definer set search_path = '' as $$
  select string_agg(format('%I = r.%I', column_name, column_name), ', ' order by ordinal_position)
  from information_schema.columns
  where table_schema = 'public' and table_name = 'entities' and is_generated = 'NEVER'
    and column_name not in ('id', 'world_id', 'created_at', 'created_by', 'updated_at');
$$;

-- Restore a snapshot (T-00.09.02) or bring a deleted entry back from the trash (T-00.09.03).
-- Restoring over a live entry first snapshots it, so the restore can be undone too.
create function public.restore_revision(p_id bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.entity_revisions;
  snap public.entities;
begin
  select * into r from public.entity_revisions where id = p_id;
  if not found or not private.is_world_dm(r.world_id) then raise exception 'not allowed'; end if;
  snap := jsonb_populate_record(null::public.entities, r.entity);

  if exists (select 1 from public.entities where id = r.entity_id) then
    perform set_config('app.force_snapshot', 'on', true);
    execute format(
      'update public.entities e set %s, updated_at = now() from jsonb_populate_record(null::public.entities, $1) r where e.id = $2',
      private.entity_restore_columns()
    ) using r.entity, r.entity_id;
    -- The snapshot above already holds the notes; the notes write below must not add another.
    perform set_config('app.force_snapshot', 'off', true);
    if r.secret is not null then
      insert into public.entity_secrets (entity_id, world_id, body) values (r.entity_id, r.world_id, r.secret)
      on conflict (entity_id) do update set body = excluded.body, updated_at = now();
    end if;
    return r.entity_id;
  end if;

  -- Back from the trash. A parent or campaign that is gone since is dropped, not fatal.
  if snap.parent_id is not null and not exists (select 1 from public.entities where id = snap.parent_id) then
    snap.parent_id := null;
  end if;
  if snap.campaign_id is not null and not exists (select 1 from public.campaigns where id = snap.campaign_id) then
    raise exception 'Its campaign was deleted, so it can''t come back';
  end if;
  insert into public.entities select (snap).*;
  if r.secret is not null then
    insert into public.entity_secrets (entity_id, world_id, body) values (r.entity_id, r.world_id, r.secret)
    on conflict (entity_id) do nothing;
  end if;
  insert into public.entity_links (source_id, target_id, world_id, dm_only, context)
  select l.source_id, l.target_id, l.world_id, l.dm_only, l.context
  from jsonb_populate_recordset(null::public.entity_links, coalesce(r.links, '[]')) l
  where exists (select 1 from public.entities where id = l.source_id)
    and exists (select 1 from public.entities where id = l.target_id)
  on conflict do nothing;
  insert into public.entity_campaign_state
  select (c).* from (
    select jsonb_populate_record(null::public.entity_campaign_state, x) c
    from jsonb_array_elements(coalesce(r.campaign_state, '[]')) x
  ) s
  where exists (select 1 from public.campaigns where id = (c).campaign_id)
  on conflict do nothing;
  -- It's out of the trash now.
  delete from public.entity_revisions where entity_id = r.entity_id and action = 'delete';
  return r.entity_id;
end;
$$;
revoke all on function public.restore_revision from public, anon;
grant execute on function public.restore_revision to authenticated;

-- Saves never set entities.updated_at, so "what changed this week" had nothing to go on.
create trigger entities_touch before update on public.entities
  for each row execute function private.touch_updated_at();
create trigger entity_secrets_touch before update on public.entity_secrets
  for each row execute function private.touch_updated_at();
