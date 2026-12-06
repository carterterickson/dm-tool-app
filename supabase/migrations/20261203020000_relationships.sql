-- Typed relationships (T-01.05.01): from, to, kind, label, reverse label, attitude (-3 to +3),
-- note, visibility and since (in-world date). Lines typed into an entry's Relationships field
-- keep working; rows here sit beside them in the graph. DM only for now: players never read it.
create table public.relationships (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  from_id uuid not null references public.entities (id) on delete cascade,
  to_id uuid not null references public.entities (id) on delete cascade,
  kind text not null default 'other' check (kind in ('family','romance','rivalry','enmity','debt','employment','membership','allegiance','mentorship','other')),
  label text not null default '' check (char_length(label) <= 120),
  reverse_label text not null default '' check (char_length(reverse_label) <= 120),
  attitude smallint not null default 0 check (attitude between -3 and 3),
  note text not null default '' check (char_length(note) <= 2000),
  dm_only boolean not null default true,
  since text not null default '' check (char_length(since) <= 120),
  created_at timestamptz not null default now(),
  check (from_id <> to_id)
);
create index relationships_world_idx on public.relationships (world_id);
create index relationships_from_idx on public.relationships (from_id);
create index relationships_to_idx on public.relationships (to_id);

create function private.relationships_same_world() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.entities where id = new.from_id and world_id = new.world_id)
     or not exists (select 1 from public.entities where id = new.to_id and world_id = new.world_id) then
    raise exception 'relationships must stay inside one world';
  end if;
  return new;
end;
$$;
create trigger relationships_world_check before insert or update on public.relationships
  for each row execute function private.relationships_same_world();

alter table public.relationships enable row level security;
create policy relationships_dm on public.relationships for all to authenticated
  using (private.is_world_dm(world_id)) with check (private.is_world_dm(world_id));
revoke all on public.relationships from anon;
grant select, insert, update, delete on public.relationships to authenticated;

-- Trash and restore (safe to run again): deleting an entry cascades its relationships away. Keep them on the
-- entry's trash record and put them back when it is restored (only where the other end
-- still exists). Runs after entities_history (trigger names fire in alphabetical order).
alter table public.entity_revisions add column if not exists relationships jsonb;

create or replace function private.entities_keep_relationships() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.entity_revisions r
  set relationships = (
    select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.relationships x
    where x.from_id = old.id or x.to_id = old.id
  )
  where r.id = (
    select max(id) from public.entity_revisions
    where entity_id = old.id and action = 'delete'
  );
  return old;
end;
$$;
drop trigger if exists entities_keep_relationships on public.entities;
create trigger entities_keep_relationships before delete on public.entities
  for each row execute function private.entities_keep_relationships();

create or replace function private.entities_restore_relationships() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rel public.relationships;
  other uuid;
  rev bigint;
begin
  for rel in
    select (jsonb_populate_record(null::public.relationships, j)).*
    from public.entity_revisions r, jsonb_array_elements(coalesce(r.relationships, '[]')) j
    where r.id = (select max(id) from public.entity_revisions where entity_id = new.id and action = 'delete')
  loop
    other := case when rel.from_id = new.id then rel.to_id else rel.from_id end;
    if exists (select 1 from public.entities where id = other) then
      insert into public.relationships select (rel).* on conflict (id) do nothing;
    else
      -- The other end is in the trash too: hand the tie to its trash record, so restoring
      -- that one later brings it back.
      select max(id) into rev from public.entity_revisions where entity_id = other and action = 'delete';
      if rev is not null then
        update public.entity_revisions
        set relationships = coalesce(relationships, '[]') || jsonb_build_array(to_jsonb(rel))
        where id = rev;
      end if;
    end if;
  end loop;
  return new;
end;
$$;
drop trigger if exists entities_restore_relationships on public.entities;
create trigger entities_restore_relationships after insert on public.entities
  for each row execute function private.entities_restore_relationships();
