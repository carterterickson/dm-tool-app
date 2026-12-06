-- Free Supabase pauses after 7 idle days. A daily Vercel cron calls this.
create function public.keepalive() returns integer
language sql stable security invoker set search_path = '' as $$ select 1 $$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
