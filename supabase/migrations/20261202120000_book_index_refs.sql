-- Book index for spells and magic items as well as creatures (T-12.09.05 extended).
-- An index row holds only what a book's index would: name, type and CR / level and school /
-- category and rarity, and the page. It points the DM to the page in their own copy, and to the
-- free SRD entry when one with the same name exists (data.srd_id). Never body text.
-- Like import_creature_refs: a reference never overwrites a full entry saved for the same slug.

create function private.import_book_refs(p_source_key text, p_items jsonb) returns int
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

  with items as (
    select m ->> 'kind' as kind, m ->> 'name' as name, private.slugify(m ->> 'name') as slug,
      (m ->> 'book_page')::int as page, nullif(m ->> 'type', '') as ctype,
      (m ->> 'challenge_rating')::numeric as cr, (m ->> 'level')::smallint as lvl,
      lower(nullif(m ->> 'school', '')) as school, lower(nullif(m ->> 'rarity', '')) as rarity,
      nullif(m ->> 'category', '') as category, coalesce((m ->> 'attunement')::boolean, false) as attune
    from jsonb_array_elements(p_items) m
    where m ->> 'kind' in ('creature', 'spell', 'magic_item')
  ),
  linked as (
    select i.*, (
      select e.id from public.compendium_entries e
      join public.content_sources s on s.id = e.source_id
      where s.kind = 'srd' and e.kind = i.kind
        and (e.slug = i.slug or e.slug = i.slug || '-form' or private.slugify(e.name) = i.slug)
      order by e.slug limit 1
    ) as srd_id
    from items i
  )
  insert into public.compendium_entries (source_id, kind, slug, name, summary, cr, creature_type,
    level, school, rarity, category, data, data_format, body_text)
  select src, l.kind, l.slug, l.name,
    concat_ws(' · ',
      case l.kind
        when 'creature' then concat_ws(' · ', initcap(l.ctype),
          case when l.cr is not null then 'CR ' || private.format_cr(l.cr) end)
        when 'spell' then case when l.lvl = 0 then initcap(l.school) || ' cantrip'
          else 'Level ' || l.lvl || ' ' || initcap(l.school) end
        else concat_ws(', ', l.category, l.rarity) || case when l.attune then ' (attunement)' else '' end
      end,
      src_title || ' p. ' || l.page),
    l.cr, lower(l.ctype), l.lvl, l.school, l.rarity, l.category,
    jsonb_strip_nulls(jsonb_build_object('name', l.name, 'book_page', l.page, 'type', lower(l.ctype),
      'challenge_rating', l.cr, 'level', l.lvl, 'school', l.school, 'rarity', l.rarity,
      'category', l.category, 'attunement', case when l.kind = 'magic_item' then l.attune end,
      'srd_id', l.srd_id)),
    'book-ref', ''
  from linked l
  on conflict (source_id, kind, slug) do update set name = excluded.name, summary = excluded.summary,
    cr = excluded.cr, creature_type = excluded.creature_type, level = excluded.level,
    school = excluded.school, rarity = excluded.rarity, category = excluded.category, data = excluded.data
  where public.compendium_entries.data_format = 'book-ref';
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function private.import_book_refs from public, anon, authenticated;
