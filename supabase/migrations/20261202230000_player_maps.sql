-- Player world maps (T-10.02.04). The DM picks which world maps players may browse between
-- sessions. Players never read public.maps: player_maps() returns only party-visible pins,
-- regions, routes and the party marker, never the secrets layer, and the map picture becomes
-- readable in Storage only while the map is shared with their campaign.

create table public.map_reveals (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  map_id uuid not null references public.maps (id) on delete cascade,
  revealed_at timestamptz not null default now(),
  primary key (campaign_id, map_id)
);

create function private.map_reveals_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select world_id from public.maps where id = new.map_id)
     is distinct from (select world_id from public.campaigns where id = new.campaign_id) then
    raise exception 'map must belong to the campaign''s world';
  end if;
  return new;
end;
$$;
create trigger map_reveals_check before insert or update on public.map_reveals
  for each row execute function private.map_reveals_check();

alter table public.map_reveals enable row level security;
create policy map_reveals_dm on public.map_reveals for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));
revoke all on public.map_reveals from anon;
grant select, insert, update, delete on public.map_reveals to authenticated;

-- Party-safe features: shared, not the secrets layer, child-map links dropped.
create function private.party_features(f jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(x - 'childMapId'), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(f) = 'array' then f else '[]'::jsonb end) x
  where x ->> 'visibility' = 'party' and coalesce(x ->> 'layer', '') <> 'secrets';
$$;

create function public.player_maps(p_campaign uuid)
returns table (id uuid, name text, path text, width int, height int, features jsonb, revealed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, m.name, a.path, a.width, a.height, private.party_features(m.features), r.revealed_at
  from public.map_reveals r
  join public.maps m on m.id = r.map_id and m.kind = 'world'
  left join public.assets a on a.id = m.asset_id
  where r.campaign_id = p_campaign
    and (private.is_campaign_member(p_campaign) or private.is_campaign_dm(p_campaign))
  order by r.revealed_at desc;
$$;
revoke all on function public.player_maps from public, anon;
grant execute on function public.player_maps to authenticated;

-- The picture of a shared map is readable by members of that campaign.
create function private.map_image_visible(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.map_reveals r
    join public.maps m on m.id = r.map_id
    join public.assets a on a.id = m.asset_id
    join public.campaign_members cm on cm.campaign_id = r.campaign_id and cm.user_id = (select auth.uid())
    where a.path = object_name
  );
$$;
revoke all on function private.map_image_visible, private.party_features from public;
grant execute on function private.map_image_visible, private.party_features to authenticated;

create policy assets_bucket_player_map_select on storage.objects for select to authenticated
  using (bucket_id = 'assets' and private.map_image_visible(name));
