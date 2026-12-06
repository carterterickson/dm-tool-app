-- Bulk import helper for creature stat blocks (WS-12). Used by admin imports run with the
-- service role (e.g. a DM's own books into their private source). Not callable through the API.
-- Items use the 5e-bits 2024 monster shape; slug, summary and search text are derived here so
-- every import path formats them the same way.

create function private.slugify(s text) returns text
language sql immutable set search_path = '' as $$
  select left(trim(both '-' from regexp_replace(lower(regexp_replace(s, '[''’]', '', 'g')), '[^a-z0-9]+', '-', 'g')), 120)
$$;

create function private.format_cr(cr numeric) returns text
language sql immutable set search_path = '' as $$
  select case cr when 0.125 then '1/8' when 0.25 then '1/4' when 0.5 then '1/2' else trim_scale(cr)::text end
$$;

create function private.ability_text(list jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce(string_agg((a ->> 'name') || '. ' || coalesce(a ->> 'desc', ''), E'\n'), '')
  from jsonb_array_elements(case when jsonb_typeof(list) = 'array' then list else '[]'::jsonb end) a
$$;

create function private.import_creatures(p_source_key text, p_items jsonb) returns int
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
    body_text = excluded.body_text;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function private.slugify, private.format_cr, private.ability_text,
  private.import_creatures from public, anon, authenticated;
