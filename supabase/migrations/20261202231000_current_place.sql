-- T-08.01.07: where the party is now, per campaign. The world map's party marker follows it.
alter table public.campaigns
  add column if not exists current_place_id uuid references public.entities (id) on delete set null;

create or replace function private.campaign_place_same_world()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.current_place_id is not null
     and new.world_id <> (select world_id from public.entities where id = new.current_place_id) then
    raise exception 'campaigns.current_place_id must belong to the same world';
  end if;
  return new;
end;
$$;

drop trigger if exists campaigns_place_same_world on public.campaigns;
create trigger campaigns_place_same_world
  before insert or update of current_place_id on public.campaigns
  for each row execute function private.campaign_place_same_world();
