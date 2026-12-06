-- WS-12 rules content: one compendium for monsters, spells, items, gear, conditions and rules.
-- Open content (SRD) has owner_id null and is read-only to every signed-in user.
-- Homebrew and private imports (e.g. a DM's own books) have an owner_id and only that user sees them.
-- Source rows are never edited by users: homebrew starts as a copy (copied_from).

create extension if not exists pg_trgm with schema extensions;

create table public.content_sources (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9][a-z0-9._-]{1,80}$'),
  title text not null check (length(title) between 1 and 200),
  system text not null default 'dnd5e-2024',
  kind text not null check (kind in ('srd', 'homebrew', 'private')),
  license text not null default '',
  attribution text not null default '',
  version text not null default '',
  owner_id uuid references auth.users (id) on delete cascade,
  imported_at timestamptz not null default now(),
  -- Open (shared) content must be SRD; anything owned is homebrew or private.
  check ((owner_id is null) = (kind = 'srd'))
);
create index content_sources_owner_idx on public.content_sources (owner_id);

create table public.compendium_entries (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.content_sources (id) on delete cascade,
  owner_id uuid references auth.users (id) on delete cascade,
  kind text not null check (kind in (
    'creature', 'spell', 'magic_item', 'equipment', 'condition',
    'feat', 'background', 'species', 'rule'
  )),
  slug text not null check (slug ~ '^[a-z0-9][a-z0-9-]{0,120}$'),
  name text not null check (length(name) between 1 and 200),
  -- One line for search results, e.g. "Large aberration, lawful evil · CR 10".
  summary text not null default '',
  -- Filter columns (null when not relevant to the kind).
  cr numeric(6, 3),
  creature_type text,
  size text,
  level smallint check (level between 0 and 9),
  school text,
  rarity text,
  category text,
  -- Full record. data_format names its shape so the stat block renderer knows how to read it.
  data jsonb not null,
  data_format text not null default '5e-bits-2024',
  -- Plain text of descriptions and abilities, for full-text search.
  body_text text not null default '',
  copied_from uuid references public.compendium_entries (id) on delete set null,
  search tsvector generated always as (
    setweight(to_tsvector('english', name), 'A')
    || setweight(to_tsvector('english', summary), 'B')
    || setweight(to_tsvector('english', body_text), 'C')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_id, kind, slug)
);
create index compendium_owner_idx on public.compendium_entries (owner_id);
create index compendium_kind_name_idx on public.compendium_entries (kind, name);
create index compendium_cr_idx on public.compendium_entries (cr) where kind = 'creature';
create index compendium_level_idx on public.compendium_entries (level) where kind = 'spell';
create index compendium_search_idx on public.compendium_entries using gin (search);
create index compendium_name_trgm_idx on public.compendium_entries
  using gin (name extensions.gin_trgm_ops);
create index compendium_copied_from_idx on public.compendium_entries (copied_from);

-- An entry's owner always matches its source's owner, so RLS on one column is enough.
create function private.compendium_sync_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.owner_id := (select owner_id from public.content_sources where id = new.source_id);
  new.updated_at := now();
  return new;
end;
$$;
create trigger compendium_sync_owner before insert or update on public.compendium_entries
  for each row execute function private.compendium_sync_owner();

-- RLS ------------------------------------------------------------------------
alter table public.content_sources enable row level security;
alter table public.compendium_entries enable row level security;

create policy sources_select on public.content_sources for select to authenticated
  using (owner_id is null or owner_id = (select auth.uid()));
create policy sources_owner_write on public.content_sources for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and kind in ('homebrew', 'private'));

create policy compendium_select on public.compendium_entries for select to authenticated
  using (owner_id is null or owner_id = (select auth.uid()));
create policy compendium_owner_write on public.compendium_entries for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    exists (
      select 1 from public.content_sources s
      where s.id = source_id and s.owner_id = (select auth.uid())
    )
  );

revoke all on public.content_sources, public.compendium_entries from anon;
grant select, insert, update, delete on public.content_sources, public.compendium_entries to authenticated;

-- Search ----------------------------------------------------------------------
-- Type-ahead search for the cockpit: "gob" finds Goblin, "fire" finds Fireball and Fire Giant,
-- "beholdr" still finds close names. Runs as the caller, so RLS decides what is visible.
create function public.search_compendium(
  q text,
  kinds text[] default null,
  max_results int default 20
) returns table (
  id uuid,
  kind text,
  name text,
  summary text,
  cr numeric,
  level smallint,
  source_key text,
  rank real
)
language sql stable security invoker set search_path = '' as $$
  with input as (
    select
      trim(q) as raw,
      nullif(
        array_to_string(
          array(
            select quote_literal(w) || ':*'
            from unnest(regexp_split_to_array(lower(regexp_replace(q, '[^[:alnum:] ]', ' ', 'g')), '\s+')) w
            where w <> ''
          ),
          ' & '
        ),
        ''
      ) as prefix_query
  ),
  tsq as (
    select raw, case when prefix_query is null then null
                     else to_tsquery('english', prefix_query) end as query
    from input
  )
  select e.id, e.kind, e.name, e.summary, e.cr, e.level, s.key,
    (case when lower(e.name) = lower(t.raw) then 10 else 0 end
     + case when lower(e.name) like lower(t.raw) || '%' then 5 else 0 end
     + coalesce(ts_rank(e.search, t.query), 0)
     + extensions.similarity(e.name, t.raw))::real as rank
  from public.compendium_entries e
  join public.content_sources s on s.id = e.source_id
  cross join tsq t
  where length(t.raw) > 0
    and (kinds is null or e.kind = any (kinds))
    and (
      (t.query is not null and e.search @@ t.query)
      or extensions.similarity(e.name, t.raw) > 0.3
    )
  order by rank desc, e.name
  limit least(greatest(max_results, 1), 100);
$$;

revoke all on function public.search_compendium from public, anon;
grant execute on function public.search_compendium to authenticated;
