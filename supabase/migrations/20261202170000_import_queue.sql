-- Automatic import (T-12.09.14): the importer files every entry it can prove and queues
-- the rest for the DM. save_entry saves a spell or magic item into a source the DM owns;
-- import_queue holds what still needs a look. Both run as the caller, so RLS decides.

create function public.save_entry(p_source_id uuid, p_kind text, p_item jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  new_id uuid;
begin
  if coalesce(trim(p_item ->> 'name'), '') = '' then
    raise exception 'name is required';
  end if;
  if p_kind not in ('spell', 'magic_item') then
    raise exception 'unsupported kind %', p_kind;
  end if;

  insert into public.compendium_entries (source_id, kind, slug, name, summary, level, school,
    rarity, category, data, data_format, body_text)
  values (
    p_source_id, p_kind, private.slugify(p_item ->> 'name'), trim(p_item ->> 'name'),
    case p_kind
      when 'spell' then
        case when (p_item ->> 'level')::int = 0
          then format('%s cantrip', p_item ->> 'school')
          else format('Level %s %s', p_item ->> 'level', p_item ->> 'school') end
        || coalesce(' (' || nullif(array_to_string(array(
             select jsonb_array_elements_text(p_item -> 'classes')), ', '), '') || ')', '')
      else concat_ws(', ', p_item ->> 'category', p_item ->> 'rarity')
    end,
    case when p_kind = 'spell' then (p_item ->> 'level')::smallint end,
    case when p_kind = 'spell' then lower(p_item ->> 'school') end,
    case when p_kind = 'magic_item' then lower(p_item ->> 'rarity') end,
    case when p_kind = 'magic_item' then p_item ->> 'category' end,
    p_item, 'dm-tool-import',
    concat_ws(E'\n', p_item ->> 'description', p_item ->> 'higher_level')
  )
  on conflict (source_id, kind, slug) do update set name = excluded.name,
    summary = excluded.summary, level = excluded.level, school = excluded.school,
    rarity = excluded.rarity, category = excluded.category, data = excluded.data,
    data_format = excluded.data_format, body_text = excluded.body_text
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.save_entry from public, anon;
grant execute on function public.save_entry to authenticated;

create table public.import_queue (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_id uuid not null references public.content_sources (id) on delete cascade,
  kind text not null check (kind in ('creature', 'spell', 'magic_item')),
  name text not null,
  pdf_page int,
  book_page int,
  -- The entry as the importer left it, what it couldn't prove, and the text it read
  -- (so the review screen can run the same checks again).
  item jsonb not null,
  issues jsonb not null default '[]',
  reads jsonb not null default '{}',
  -- The entry cropped from the page (a small JPEG data URL), shown beside each question.
  image text check (image is null or length(image) < 600000),
  status text not null default 'open' check (status in ('open', 'saved', 'dismissed')),
  created_at timestamptz not null default now()
);

create index import_queue_owner_status on public.import_queue (owner_id, status, created_at);

alter table public.import_queue enable row level security;

create policy "owner reads own queue" on public.import_queue
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "owner adds to own queue" on public.import_queue
  for insert to authenticated with check (owner_id = (select auth.uid()) and exists (
    select 1 from public.content_sources s
    where s.id = source_id and s.owner_id = (select auth.uid())));
create policy "owner updates own queue" on public.import_queue
  for update to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "owner deletes own queue" on public.import_queue
  for delete to authenticated using (owner_id = (select auth.uid()));
