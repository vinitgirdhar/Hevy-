-- 08 · Self-service account deletion
-- The app calls delete_my_account() after the user types DELETE and confirms.
-- Removing the auth user cascades to every table that references it (profiles, routines,
-- sessions → session_exercises → sets, body_metrics, custom exercises).

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
