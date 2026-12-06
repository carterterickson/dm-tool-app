-- Fix: attendance, the prep checklist and the clock/timer all saved sessions.prep by
-- reading it, changing it in the app and writing the whole object back. Two saves at the
-- same moment could overwrite each other. This function changes only the given keys in
-- one statement, so concurrent saves to different keys can't clobber each other.
-- Security invoker: the sessions RLS policies still decide who may update.

create or replace function public.patch_session_prep(p_id uuid, p_set jsonb, p_drop text[] default '{}')
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  update public.sessions
     set prep = (coalesce(prep, '{}'::jsonb) || coalesce(p_set, '{}'::jsonb)) - coalesce(p_drop, '{}'::text[])
   where id = p_id
  returning prep;
$$;

revoke all on function public.patch_session_prep(uuid, jsonb, text[]) from public, anon;
grant execute on function public.patch_session_prep(uuid, jsonb, text[]) to authenticated;
