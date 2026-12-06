-- Renown score and the target's attitude saved together (T-01.05.06, review fix for #59).
-- One transaction: both writes land or neither does. p_prev_score guards against a
-- concurrent change: if the stored score moved since the caller read it, nothing is written.
create function public.save_renown(
  p_track uuid,
  p_prev_score text,
  p_fields jsonb,
  p_target uuid default null,
  p_target_fields jsonb default null
) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  w uuid;
  cur text;
begin
  select world_id, coalesce(fields ->> 'score', '') into w, cur
    from public.entities where id = p_track and type = 'renown' for update;
  if w is null or not private.is_world_dm(w) then
    raise exception 'renown track not found or not yours';
  end if;
  if cur is distinct from coalesce(p_prev_score, '') then
    return false;
  end if;
  update public.entities set fields = p_fields where id = p_track;
  if p_target is not null and p_target_fields is not null then
    if not exists (select 1 from public.entities where id = p_target and world_id = w) then
      raise exception 'target not in this world';
    end if;
    insert into public.entity_secrets (entity_id, world_id, body)
    values (p_target, w, jsonb_build_object('md', '', 'fields', p_target_fields))
    on conflict (entity_id) do update
      set body = jsonb_set(coalesce(public.entity_secrets.body, '{}'::jsonb), '{fields}', p_target_fields);
  end if;
  return true;
end;
$$;
revoke all on function public.save_renown from public, anon;
grant execute on function public.save_renown to authenticated;
