-- Fix: deleting a world, or a user who owns one, failed. Two causes:
-- 1. The history trigger tried to save each deleted entity to the trash of the world
--    being deleted, which broke "entity_revisions_world_id_fkey".
-- 2. entities.created_by blocked deleting its user (see the end of this file).

create or replace function private.entities_history() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s jsonb := (select body from public.entity_secrets where entity_id = old.id);
begin
  -- Deleting the whole world (or its owner's account) cascades here after the world row
  -- is gone. Skip the history copy then: it would point at a world that no longer
  -- exists and the foreign key would block the delete.
  if not exists (select 1 from public.worlds w where w.id = old.world_id) then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'UPDATE' then
    -- Ignore saves that change nothing but the timestamp (or a deleted creator).
    if (to_jsonb(old) - 'updated_at' - 'created_by') = (to_jsonb(new) - 'updated_at' - 'created_by') then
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

-- Fix: deleting a user failed while entities still named them as creator. Every other
-- created_by column already lets go of a deleted user; this one now does too.
alter table public.entities alter column created_by drop not null;
alter table public.entities drop constraint entities_created_by_fkey;
alter table public.entities add constraint entities_created_by_fkey
  foreign key (created_by) references auth.users (id) on delete set null;
