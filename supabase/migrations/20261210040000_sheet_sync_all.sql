-- Card #534 (Dec 10): the party's numbers come straight from the players' sheets. The sheet trigger
-- now also copies speed, passive Insight and Investigation, and the saves line to the PC, so the
-- party strip, initiative and Party stats never need typing for a player with a sheet. Then it
-- back-fills every PC that already has a sheet.

create or replace function private.pc_sheets_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s jsonb := coalesce(new.stats, '{}'::jsonb);
  synced jsonb := '{}'::jsonb;
  k text;
begin
  if not exists (
    select 1 from public.entities where id = new.entity_id and type = 'pc' and campaign_id = new.campaign_id
  ) then
    raise exception 'pc_sheets.entity_id must be a PC of the same campaign';
  end if;
  new.updated_at := now();
  -- Keep the DM's PC dossier numbers in step with the player's sheet (party strip, initiative).
  if coalesce((select sync_stats from public.player_settings where campaign_id = new.campaign_id), true) then
    foreach k in array array['ac', 'hp_max', 'init', 'passive', 'passive_insight', 'passive_investigation', 'speed'] loop
      if s ? k and (s ->> k) ~ '^-?[0-9]{1,3}$' then
        synced := synced || jsonb_build_object(k, s ->> k);
      end if;
    end loop;
    if s ? 'saves' and length(s ->> 'saves') between 1 and 140 then
      synced := synced || jsonb_build_object('saves', s ->> 'saves');
    end if;
    if synced <> '{}'::jsonb then
      update public.entities set fields = fields || synced where id = new.entity_id;
    end if;
  end if;
  return new;
end;
$$;

-- Back-fill: re-run the trigger on every sheet (it only touches updated_at and the PC's numbers).
update public.pc_sheets set stats = stats;
