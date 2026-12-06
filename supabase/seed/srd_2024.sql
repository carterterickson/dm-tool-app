-- Loads the 5e 2024 SRD (SRD 5.2.1, CC-BY-4.0) into the compendium (T-12.01.02, T-12.01.04).
-- Source data: 5e-bits/5e-database, pinned to one commit so every run loads the same thing.
-- The database fetches the JSON itself, so this runs from the SQL editor or the Supabase MCP
-- with no local tooling. Re-runnable: rows are upserted in place (ids stay stable) and rows
-- that left the SRD are removed. Users never edit these rows; homebrew copies them instead.
--
-- To update: change srd_commit below, run the whole file, then run supabase/tests/compendium.sql.

create extension if not exists http with schema extensions;

create temp table srd_raw (file text primary key, body jsonb not null);

do $$
declare
  srd_commit constant text := 'a6212beb4b278917c2cff41c2b04c4ef4f3e0d6f';
  base text := 'https://raw.githubusercontent.com/5e-bits/5e-database/' || srd_commit || '/src/2024/en/5e-SRD-';
  f text;
  res extensions.http_response;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '60');
  foreach f in array array['Monsters', 'Spells', 'Magic-Items', 'Equipment', 'Poisons', 'Conditions',
    'Feats', 'Backgrounds', 'Species', 'Weapon-Mastery-Properties', 'Weapon-Properties',
    'Damage-Types', 'Skills'] loop
    res := extensions.http_get(base || f || '.json');
    if res.status <> 200 then
      raise exception 'fetch % failed: HTTP %', f, res.status;
    end if;
    insert into srd_raw values (f, res.content::jsonb);
  end loop;
  insert into srd_raw values ('_version', to_jsonb('5e-bits/5e-database@' || left(srd_commit, 12)));
end $$;

create function pg_temp.slug(s text) returns text language sql immutable as $$
  select left(trim(both '-' from regexp_replace(lower(regexp_replace(s, '[''’]', '', 'g')), '[^a-z0-9]+', '-', 'g')), 120)
$$;
create function pg_temp.fmt_cr(cr numeric) returns text language sql immutable as $$
  select case cr when 0.125 then '1/8' when 0.25 then '1/4' when 0.5 then '1/2' else trim_scale(cr)::text end
$$;
create function pg_temp.ordinal(n int) returns text language sql immutable as $$
  select n || case n when 1 then 'st' when 2 then 'nd' when 3 then 'rd' else 'th' end
$$;
-- "Name. Description" lines for a list of abilities/actions.
create function pg_temp.abilities(list jsonb) returns text language sql immutable as $$
  select coalesce(string_agg((a ->> 'name') || '. ' || coalesce(a ->> 'desc', ''), E'\n'), '')
  from jsonb_array_elements(coalesce(list, '[]'::jsonb)) a
$$;
create function pg_temp.items(f text) returns setof jsonb language sql stable as $$
  select jsonb_array_elements(body) from srd_raw where file = f
$$;

insert into public.content_sources (key, title, system, kind, license, attribution, version)
values (
  'srd-5.2.1',
  'System Reference Document 5.2.1',
  'dnd5e-2024',
  'srd',
  'CC-BY-4.0',
  'This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.',
  (select body #>> '{}' from srd_raw where file = '_version')
)
on conflict (key) do update set title = excluded.title, license = excluded.license,
  attribution = excluded.attribution, version = excluded.version, imported_at = now();

create temp table srd_rows as
-- Creatures
select 'creature' as kind, pg_temp.slug(m ->> 'index') as slug, m ->> 'name' as name,
  format('%s %s, %s · CR %s%s', m ->> 'size', m ->> 'type', m ->> 'alignment',
    pg_temp.fmt_cr((m ->> 'challenge_rating')::numeric),
    case when m ? 'xp' then ' (' || to_char((m ->> 'xp')::int, 'FM999,999,999') || ' XP)' else '' end) as summary,
  (m ->> 'challenge_rating')::numeric as cr, m ->> 'type' as creature_type, m ->> 'size' as size,
  null::smallint as level, null::text as school, null::text as rarity, null::text as category,
  m as data,
  concat_ws(E'\n', pg_temp.abilities(m -> 'special_abilities'), pg_temp.abilities(m -> 'actions'),
    pg_temp.abilities(m -> 'bonus_actions'), pg_temp.abilities(m -> 'reactions'),
    pg_temp.abilities(m -> 'legendary_actions')) as body_text
from pg_temp.items('Monsters') m
union all
-- Spells
select 'spell', pg_temp.slug(s ->> 'index'), s ->> 'name',
  concat_ws(' · ',
    case when (s ->> 'level')::int = 0 then (s #>> '{school,name}') || ' cantrip'
         else pg_temp.ordinal((s ->> 'level')::int) || '-level ' || lower(s #>> '{school,name}') end
    || case
         when (s ->> 'concentration')::boolean and (s ->> 'ritual')::boolean then ' (concentration, ritual)'
         when (s ->> 'concentration')::boolean then ' (concentration)'
         when (s ->> 'ritual')::boolean then ' (ritual)'
         else '' end,
    nullif((select string_agg(c ->> 'name', ', ') from jsonb_array_elements(s -> 'classes') c), '')),
  null, null, null, (s ->> 'level')::smallint, lower(s #>> '{school,name}'), null, null,
  s, concat_ws(E'\n', s ->> 'description', s ->> 'higher_level')
from pg_temp.items('Spells') s
union all
-- Magic items
select 'magic_item', pg_temp.slug(i ->> 'index'), i ->> 'name',
  concat_ws(', ', i #>> '{equipment_category,name}', lower(i #>> '{rarity,name}'),
    case when (i ->> 'attunement')::boolean then 'requires attunement' end),
  null, null, null, null, null, lower(i #>> '{rarity,name}'), i #>> '{equipment_category,name}',
  i, coalesce(i ->> 'desc', '')
from pg_temp.items('Magic-Items') i
union all
-- Equipment
select 'equipment', pg_temp.slug(e ->> 'index'), e ->> 'name',
  concat_ws(' · ',
    nullif((select string_agg(c ->> 'name', ', ') from jsonb_array_elements(e -> 'equipment_categories') c), ''),
    case when e ? 'cost' then (e #>> '{cost,quantity}') || ' ' || (e #>> '{cost,unit}') end),
  null, null, null, null, null, null, e #>> '{equipment_categories,0,name}',
  e, coalesce(e ->> 'description', '')
from pg_temp.items('Equipment') e
union all
select 'equipment', 'poison-' || pg_temp.slug(p ->> 'index'), p ->> 'name',
  format('Poison (%s) · %s gp', p ->> 'type', p ->> 'cost'),
  null, null, null, null, null, null, 'Poison', p, coalesce(p ->> 'description', '')
from pg_temp.items('Poisons') p
union all
-- Conditions
select 'condition', pg_temp.slug(c ->> 'index'), c ->> 'name',
  left(split_part(replace(split_part(c ->> 'description', E'\n', 2), '**', ''), '. ', 1), 160),
  null, null, null, null, null, null, null, c, coalesce(c ->> 'description', '')
from pg_temp.items('Conditions') c
union all
-- Feats, backgrounds, species
select 'feat', pg_temp.slug(r ->> 'index'), r ->> 'name', initcap(coalesce(r ->> 'type', '')) || ' feat',
  null, null, null, null, null, null, r ->> 'type', r, coalesce(r ->> 'description', '')
from pg_temp.items('Feats') r
union all
select 'background', pg_temp.slug(r ->> 'index'), r ->> 'name', 'Background',
  null, null, null, null, null, null, null, r, coalesce(r ->> 'description', '')
from pg_temp.items('Backgrounds') r
union all
select 'species', pg_temp.slug(r ->> 'index'), r ->> 'name',
  format('%s %s · speed %s ft.', r ->> 'size', r ->> 'type', r ->> 'speed'),
  null, null, r ->> 'size', null, null, null, null, r, coalesce(r ->> 'description', '')
from pg_temp.items('Species') r
union all
-- Rules glossary
select 'rule', 'mastery-' || pg_temp.slug(r ->> 'index'), r ->> 'name', 'Weapon mastery',
  null, null, null, null, null, null, 'Weapon mastery', r, coalesce(r ->> 'description', '')
from pg_temp.items('Weapon-Mastery-Properties') r
union all
select 'rule', 'weapon-property-' || pg_temp.slug(r ->> 'index'), r ->> 'name', 'Weapon property',
  null, null, null, null, null, null, 'Weapon property', r, coalesce(r ->> 'description', '')
from pg_temp.items('Weapon-Properties') r
union all
select 'rule', 'damage-' || pg_temp.slug(r ->> 'index'), r ->> 'name', 'Damage type · ' || coalesce(r ->> 'description', ''),
  null, null, null, null, null, null, 'Damage type', r, coalesce(r ->> 'description', '')
from pg_temp.items('Damage-Types') r
union all
select 'rule', 'skill-' || pg_temp.slug(r ->> 'index'), r ->> 'name', 'Skill · ' || coalesce(r #>> '{ability_score,name}', ''),
  null, null, null, null, null, null, 'Skill', r, coalesce(r ->> 'description', '')
from pg_temp.items('Skills') r;

insert into public.compendium_entries (source_id, kind, slug, name, summary, cr, creature_type, size,
  level, school, rarity, category, data, data_format, body_text)
select (select id from public.content_sources where key = 'srd-5.2.1'), kind, slug, name, summary, cr,
  creature_type, size, level, school, rarity, category, data, '5e-bits-2024', body_text
from srd_rows
on conflict (source_id, kind, slug) do update set name = excluded.name, summary = excluded.summary,
  cr = excluded.cr, creature_type = excluded.creature_type, size = excluded.size, level = excluded.level,
  school = excluded.school, rarity = excluded.rarity, category = excluded.category, data = excluded.data,
  data_format = excluded.data_format, body_text = excluded.body_text;

-- Remove rows that are no longer in the SRD data.
delete from public.compendium_entries e
using public.content_sources s
where e.source_id = s.id and s.key = 'srd-5.2.1'
  and not exists (select 1 from srd_rows r where r.kind = e.kind and r.slug = e.slug);

-- Re-apply SRD fields the upstream data lacks (initiative, legendary uses); see
-- migration 20261202082000_srd_enrich_function.sql.
select public.srd_enrich();

drop table srd_rows;
drop table srd_raw;
-- The loader is the only user of outbound HTTP; don't leave it enabled.
drop extension http;

select e.kind, count(*) from public.compendium_entries e
join public.content_sources s on s.id = e.source_id and s.key = 'srd-5.2.1'
group by e.kind order by e.kind;
