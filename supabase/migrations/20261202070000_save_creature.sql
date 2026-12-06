-- Lets a signed-in DM save one creature into a source they own (Import my PDFs, homebrew).
-- Runs as the caller, so RLS decides: only owned homebrew/private sources accept writes.
-- Slug, summary and search text are derived the same way as the bulk importers.

grant execute on function private.slugify, private.format_cr, private.ability_text to authenticated;

create function public.save_creature(p_source_id uuid, p_item jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  new_id uuid;
begin
  if coalesce(trim(p_item ->> 'name'), '') = '' then
    raise exception 'name is required';
  end if;

  insert into public.compendium_entries (source_id, kind, slug, name, summary, cr, creature_type, size,
    data, data_format, body_text)
  values (
    p_source_id, 'creature', private.slugify(p_item ->> 'name'), trim(p_item ->> 'name'),
    format('%s %s, %s · CR %s%s', p_item ->> 'size', p_item ->> 'type', p_item ->> 'alignment',
      coalesce(private.format_cr((p_item ->> 'challenge_rating')::numeric), '?'),
      case when coalesce(p_item ->> 'xp', '') <> ''
        then ' (' || to_char((p_item ->> 'xp')::int, 'FM999,999,999') || ' XP)' else '' end),
    (p_item ->> 'challenge_rating')::numeric, lower(p_item ->> 'type'), p_item ->> 'size',
    p_item, '5e-bits-2024',
    concat_ws(E'\n', private.ability_text(p_item -> 'special_abilities'),
      private.ability_text(p_item -> 'actions'), private.ability_text(p_item -> 'bonus_actions'),
      private.ability_text(p_item -> 'reactions'), private.ability_text(p_item -> 'legendary_actions'))
  )
  on conflict (source_id, kind, slug) do update set name = excluded.name, summary = excluded.summary,
    cr = excluded.cr, creature_type = excluded.creature_type, size = excluded.size, data = excluded.data,
    data_format = excluded.data_format, body_text = excluded.body_text
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.save_creature from public, anon;
grant execute on function public.save_creature to authenticated;
