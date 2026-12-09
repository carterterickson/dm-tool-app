-- Crop panel for AI pictures (Carter, card #423, Dec 9): after a picture is made, the DM drags it
-- inside the banner frame to choose what's cut off top and bottom. focus_y is the picture's
-- vertical position in the frame, 0 = top edge shows, 100 = bottom edge shows (CSS
-- object-position). Null = never framed: the page centres it, and an AI picture asks to be framed.
alter table public.assets add column if not exists focus_y real
  check (focus_y is null or (focus_y >= 0 and focus_y <= 100));

-- Players see the DM's framing on their wiki pages too. Same rule as before, plus focus_y.
drop function if exists public.player_portraits(uuid);
create function public.player_portraits(p_campaign uuid)
returns table (entity_id uuid, path text, focus_y real)
language sql stable security definer set search_path = '' as $$
  select distinct on (l.entity_id) l.entity_id, a.path, a.focus_y
  from public.asset_links l
  join public.campaigns c on c.id = p_campaign and c.world_id = l.world_id
  join public.assets a on a.id = l.asset_id
  where l.role = 'portrait'
    and private.is_campaign_member(p_campaign)
    and private.entry_known(l.entity_id, p_campaign, true)
  order by l.entity_id, l.created_at desc;
$$;
revoke all on function public.player_portraits from public, anon;
grant execute on function public.player_portraits to authenticated;
