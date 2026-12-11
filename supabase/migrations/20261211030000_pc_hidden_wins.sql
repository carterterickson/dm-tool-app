-- Fix for PR #581 (Codex P1): a player's "Only me and the DM" must win over an earlier campaign
-- reveal ("Players know this" or a reveal tier). player_wiki() shows a row when
-- entity_campaign_state.revealed is true, whatever its visibility, so hiding also clears that
-- reveal for every campaign. The DM can still reveal it again on purpose.

create or replace function public.set_my_pc_hidden(p_entity uuid, p_hidden boolean)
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
    update public.entity_campaign_state set revealed = false where entity_id = p_entity and revealed;
    return 'hidden';
  end if;
  update public.entities set visibility = 'party', visible_to = '{}' where id = p_entity;
  return 'party';
end;
$$;
revoke all on function public.set_my_pc_hidden from public;
grant execute on function public.set_my_pc_hidden to authenticated;
