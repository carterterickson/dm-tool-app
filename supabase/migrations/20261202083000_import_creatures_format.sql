-- A full stat block imported over a book reference kept data_format = 'book-ref', so a later
-- reference import (which only overwrites 'book-ref' rows) could erase the full block. The
-- conflict update now sets data_format too. Live data had no such rows when this ran.
create or replace function private.import_creatures(p_source_key text, p_items jsonb) returns int
language plpgsql set search_path = '' as $$
declare
  src uuid;
  n int;
begin
  select id into src from public.content_sources where key = p_source_key;
  if src is null then
    raise exception 'unknown content source %', p_source_key;
  end if;

  insert into public.compendium_entries (source_id, kind, slug, name, summary, cr, creature_type, size,
    data, data_format, body_text)
  select src, 'creature', private.slugify(m ->> 'name'), m ->> 'name',
    format('%s %s, %s · CR %s%s', m ->> 'size', m ->> 'type', m ->> 'alignment',
      private.format_cr((m ->> 'challenge_rating')::numeric),
      case when m ? 'xp' then ' (' || to_char((m ->> 'xp')::int, 'FM999,999,999') || ' XP)' else '' end),
    (m ->> 'challenge_rating')::numeric, m ->> 'type', m ->> 'size',
    m, '5e-bits-2024',
    concat_ws(E'\n', private.ability_text(m -> 'special_abilities'), private.ability_text(m -> 'actions'),
      private.ability_text(m -> 'bonus_actions'), private.ability_text(m -> 'reactions'),
      private.ability_text(m -> 'legendary_actions'))
  from jsonb_array_elements(p_items) m
  on conflict (source_id, kind, slug) do update set name = excluded.name, summary = excluded.summary,
    cr = excluded.cr, creature_type = excluded.creature_type, size = excluded.size, data = excluded.data,
    data_format = excluded.data_format, body_text = excluded.body_text;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function private.import_creatures from public, anon, authenticated;
