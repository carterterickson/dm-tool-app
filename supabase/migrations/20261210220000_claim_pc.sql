-- First-time review, choice 7 (Dec 10): a player who joins with no character can claim one of the
-- campaign's player characters nobody plays yet. Making a new one goes to the DM as a proposal.

-- The campaign's player characters with no player, for members choosing theirs.
create function public.unclaimed_pcs(p_campaign uuid)
returns table (id uuid, name text, summary text)
language sql stable security definer set search_path = '' as $$
  select e.id, e.name, e.summary
  from public.entities e
  where e.campaign_id = p_campaign and e.type = 'pc' and e.archived_at is null
    and e.status not in ('retired', 'dead')
    and not exists (select 1 from public.pc_players pp where pp.entity_id = e.id)
    and (private.is_campaign_member(p_campaign) or private.is_campaign_dm(p_campaign))
  order by e.name;
$$;

-- A player says "that's me". Only for a character nobody plays yet.
create function public.claim_pc(p_campaign uuid, p_entity uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.campaign_members
    where campaign_id = p_campaign and user_id = (select auth.uid()) and role = 'player'
  ) then
    raise exception 'Only a player in this campaign can claim a character';
  end if;
  if not exists (
    select 1 from public.entities
    where id = p_entity and campaign_id = p_campaign and type = 'pc' and archived_at is null
  ) then
    raise exception 'That character is not in this campaign';
  end if;
  insert into public.pc_players (entity_id, campaign_id, user_id)
  values (p_entity, p_campaign, (select auth.uid()))
  on conflict (entity_id) do nothing;
  if not found then
    raise exception 'Someone already plays that character';
  end if;
end;
$$;

revoke all on function public.unclaimed_pcs(uuid) from public, anon;
revoke all on function public.claim_pc(uuid, uuid) from public, anon;
grant execute on function public.unclaimed_pcs(uuid) to authenticated;
grant execute on function public.claim_pc(uuid, uuid) to authenticated;
