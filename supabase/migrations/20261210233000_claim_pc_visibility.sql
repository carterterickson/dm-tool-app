-- Codex on #573: unclaimed_pcs showed every unclaimed PC, even ones the DM keeps hidden or
-- name-only. Players now see only what player_wiki() would show them (summary blank on a
-- name-only reveal), and claim_pc only accepts a character the player can see.
-- p_as lets the DM preview the list as a player, like player_wiki.

create or replace function private.pc_visible_to(p_entity uuid, p_campaign uuid, p_viewer uuid)
returns text
language sql stable security definer set search_path = '' as $$
  -- The reveal tier the viewer has on this PC, or null when they can't see it.
  select coalesce(s.tier, 'full')
  from public.entities e
  left join public.entity_campaign_state s on s.entity_id = e.id and s.campaign_id = p_campaign
  where e.id = p_entity
    and coalesce(s.tier, 'full') <> 'hidden'
    and (
      e.visibility in ('party', 'public')
      or (e.visibility = 'players' and p_viewer = any (e.visible_to))
      or coalesce(s.revealed, false)
    );
$$;

drop function if exists public.unclaimed_pcs(uuid);

create function public.unclaimed_pcs(p_campaign uuid, p_as uuid default null)
returns table (id uuid, name text, summary text)
language plpgsql stable security definer set search_path = '' as $$
declare
  viewer uuid := coalesce(p_as, auth.uid());
  dm_self boolean;
begin
  if viewer is distinct from auth.uid() then
    if not private.is_campaign_dm(p_campaign) then raise exception 'not allowed'; end if;
  elsif not (private.is_campaign_member(p_campaign) or private.is_campaign_dm(p_campaign)) then
    raise exception 'not allowed';
  end if;
  -- The DM looking as themselves sees everything; anyone else sees what a player would.
  dm_self := viewer = auth.uid() and private.is_campaign_dm(p_campaign);
  return query
    select e.id, e.name,
      case when coalesce(private.pc_visible_to(e.id, p_campaign, viewer), 'full') = 'name' and not dm_self then '' else e.summary end
    from public.entities e
    where e.campaign_id = p_campaign and e.type = 'pc' and e.archived_at is null
      and e.status not in ('retired', 'dead')
      and not exists (select 1 from public.pc_players pp where pp.entity_id = e.id)
      and (dm_self or private.pc_visible_to(e.id, p_campaign, viewer) is not null)
    order by e.name;
end;
$$;

create or replace function public.claim_pc(p_campaign uuid, p_entity uuid)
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
  ) or private.pc_visible_to(p_entity, p_campaign, (select auth.uid())) is null then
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

revoke all on function private.pc_visible_to(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.unclaimed_pcs(uuid, uuid) from public, anon;
grant execute on function public.unclaimed_pcs(uuid, uuid) to authenticated;
