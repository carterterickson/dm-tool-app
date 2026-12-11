-- Usage test pick (Carter, Dec 10): a player character's page is visible to the party by default,
-- and its player can hide it from the other players. The DM always sees every page, and DM-only
-- notes stay in entity_secrets either way. Hidden = visibility 'players' with only that PC's
-- player in visible_to. A player can only switch between 'party' and that: a page the DM keeps
-- DM-only stays DM-only.

create function public.set_my_pc_hidden(p_entity uuid, p_hidden boolean)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  cur public.visibility;
begin
  if me is null or not exists (select 1 from public.pc_players where entity_id = p_entity and user_id = me) then
    raise exception 'not your character';
  end if;
  select visibility into cur from public.entities where id = p_entity and type = 'pc';
  if cur is null then raise exception 'not a player character'; end if;
  if cur not in ('party', 'players') then return 'dm'; end if;
  if p_hidden then
    update public.entities set visibility = 'players', visible_to = array[me] where id = p_entity;
    return 'hidden';
  end if;
  update public.entities set visibility = 'party', visible_to = '{}' where id = p_entity;
  return 'party';
end;
$$;
revoke all on function public.set_my_pc_hidden from public;
grant execute on function public.set_my_pc_hidden to authenticated;
