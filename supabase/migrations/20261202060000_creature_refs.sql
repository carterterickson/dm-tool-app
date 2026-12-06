-- Creature index entries (T-12.09.05): name, CR, type and book page only, so search can point
-- to the page in a DM's own book. A full stat block saved later for the same slug replaces the
-- reference; a reference never overwrites a full block.

create function private.import_creature_refs(p_source_key text, p_items jsonb) returns int
language plpgsql set search_path = '' as $$
declare
  src uuid;
  src_title text;
  n int;
begin
  select id, title into src, src_title from public.content_sources where key = p_source_key;
  if src is null then
    raise exception 'unknown content source %', p_source_key;
  end if;

  insert into public.compendium_entries (source_id, kind, slug, name, summary, cr, creature_type,
    data, data_format, body_text)
  select src, 'creature', private.slugify(m ->> 'name'), m ->> 'name',
    concat_ws(' · ', initcap(nullif(m ->> 'type', '')),
      case when m ? 'challenge_rating' then 'CR ' || private.format_cr((m ->> 'challenge_rating')::numeric) end,
      src_title || ' p. ' || (m ->> 'book_page')),
    (m ->> 'challenge_rating')::numeric, lower(nullif(m ->> 'type', '')),
    jsonb_build_object('name', m ->> 'name', 'book_page', (m ->> 'book_page')::int,
      'challenge_rating', (m ->> 'challenge_rating')::numeric, 'type', lower(nullif(m ->> 'type', ''))),
    'book-ref', ''
  from jsonb_array_elements(p_items) m
  on conflict (source_id, kind, slug) do update set summary = excluded.summary, cr = excluded.cr,
    creature_type = excluded.creature_type, data = excluded.data
  where public.compendium_entries.data_format = 'book-ref';
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function private.import_creature_refs from public, anon, authenticated;
