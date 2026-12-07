-- Player wiki pages show an entry's portrait (Dec 7 facelift, item page pick A). Players see a
-- portrait only for entries they can see the look of (entry_known with p_looks, same rule as
-- 3D models): not hidden, not name-only. Nothing about the asset itself is exposed beyond its path.

create function public.player_portraits(p_campaign uuid)
returns table (entity_id uuid, path text)
language sql stable security definer set search_path = '' as $$
  select distinct on (l.entity_id) l.entity_id, a.path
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

-- The portrait file itself is readable by a campaign member who may see that entry's look.
create function private.portrait_file_visible(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.assets a
    join public.asset_links l on l.asset_id = a.id and l.role = 'portrait'
    join public.campaigns c on c.world_id = l.world_id
    join public.campaign_members m on m.campaign_id = c.id and m.user_id = (select auth.uid())
    where a.path = object_name
      and private.entry_known(l.entity_id, c.id, true)
  );
$$;
revoke all on function private.portrait_file_visible from public;
grant execute on function private.portrait_file_visible to authenticated;

create policy assets_bucket_player_portrait_select on storage.objects for select to authenticated
  using (bucket_id = 'assets' and private.portrait_file_visible(name));
