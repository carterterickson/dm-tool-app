-- Usage test pick (Carter, Dec 10): one "Give to" row for every handout. A written handout (a
-- letter, wanted poster, broadsheet or journal page from the Handouts page) can now go to the
-- party's phones or one player's phone, like a file. One row per give: whole party (user_id
-- null) or one player.

create table public.letter_reveals (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  handout_id uuid not null references public.handouts (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  revealed_at timestamptz not null default now(),
  unique nulls not distinct (campaign_id, handout_id, user_id)
);
create index letter_reveals_campaign_idx on public.letter_reveals (campaign_id, revealed_at desc);

create function private.letter_reveals_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select world_id from public.handouts where id = new.handout_id)
     <> (select world_id from public.campaigns where id = new.campaign_id) then
    raise exception 'handout must belong to the campaign''s world';
  end if;
  if new.user_id is not null and not exists (
    select 1 from public.campaign_members where campaign_id = new.campaign_id and user_id = new.user_id
  ) then
    raise exception 'letter_reveals.user_id must be a member of the campaign';
  end if;
  return new;
end;
$$;
create trigger letter_reveals_check before insert or update on public.letter_reveals
  for each row execute function private.letter_reveals_check();

alter table public.letter_reveals enable row level security;
create policy letter_reveals_dm on public.letter_reveals for all to authenticated
  using (private.is_campaign_dm(campaign_id)) with check (private.is_campaign_dm(campaign_id));
revoke all on public.letter_reveals from anon;
grant select, insert, update, delete on public.letter_reveals to authenticated;

-- Written handouts one player can see in one campaign, newest first.
create function public.player_letters(p_campaign uuid)
returns table (handout_id uuid, title text, style text, body text, image_path text,
  just_for_me boolean, revealed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select distinct on (h.id) h.id, h.title, h.style, h.body, a.path,
    r.user_id is not null, r.revealed_at
  from public.letter_reveals r
  join public.handouts h on h.id = r.handout_id
  left join public.assets a on a.id = h.asset_id
  where r.campaign_id = p_campaign
    and private.is_campaign_member(p_campaign)
    and (r.user_id is null or r.user_id = (select auth.uid()))
  order by h.id, r.revealed_at desc;
$$;
revoke all on function public.player_letters from public;
grant execute on function public.player_letters to authenticated;

-- A letter's picture is readable by the players it was given to, like a shared file.
create or replace function private.handout_visible(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.handout_reveals r
    join public.assets a on a.id = r.asset_id
    join public.campaign_members m on m.campaign_id = r.campaign_id and m.user_id = (select auth.uid())
    where (a.path = object_name or a.thumb_path = object_name)
      and (r.user_id is null or r.user_id = (select auth.uid()))
  ) or exists (
    select 1 from public.letter_reveals r
    join public.handouts h on h.id = r.handout_id
    join public.assets a on a.id = h.asset_id
    join public.campaign_members m on m.campaign_id = r.campaign_id and m.user_id = (select auth.uid())
    where (a.path = object_name or a.thumb_path = object_name)
      and (r.user_id is null or r.user_id = (select auth.uid()))
  );
$$;
