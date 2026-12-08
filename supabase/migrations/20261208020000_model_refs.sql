-- Reference pictures on 3D requests (Carter's review #342): anyone who can ask for a model in a
-- world (its DM, or a player in one of its campaigns) may add pictures under <world>/refs/.
-- The DM already reads everything in the world's folder; a player reads only their own uploads.
create function private.can_add_model_ref(object_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  w text := split_part(object_name, '/', 1);
begin
  if w !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or split_part(object_name, '/', 2) <> 'refs' then
    return false;
  end if;
  return private.is_world_dm(w::uuid) or exists (
    select 1 from public.campaigns c
    join public.campaign_members m on m.campaign_id = c.id and m.user_id = (select auth.uid())
    where c.world_id = w::uuid
  );
end;
$$;
revoke all on function private.can_add_model_ref from public;
grant execute on function private.can_add_model_ref to authenticated;

create policy assets_bucket_model_ref_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'assets' and private.can_add_model_ref(name));
create policy assets_bucket_model_ref_select on storage.objects for select to authenticated
  using (bucket_id = 'assets' and split_part(name, '/', 2) = 'refs' and owner = (select auth.uid()));
create policy assets_bucket_model_ref_delete on storage.objects for delete to authenticated
  using (bucket_id = 'assets' and split_part(name, '/', 2) = 'refs' and owner = (select auth.uid()));
