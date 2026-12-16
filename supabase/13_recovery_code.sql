-- 13 · Restore on a new phone with a recovery code
-- Run once in Supabase → SQL Editor. Safe to re-run.
--
-- Accounts are anonymous, so a new phone gets a new account and RLS hides the old backup row.
-- Each phone shows a recovery code (Settings → Data); only its SHA-256 is stored here.
-- restore_backup(code) returns the newest backup whose hash matches, and nothing else.

alter table public.user_data add column if not exists recovery_hash text;
create index if not exists user_data_recovery_hash on public.user_data (recovery_hash);

create or replace function public.restore_backup(code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'routines', routines,
    'sessions', sessions,
    'custom_exercises', custom_exercises,
    'settings', settings,
    'updated_at', updated_at
  )
  from public.user_data
  where length(code) >= 16
    and recovery_hash = encode(sha256(convert_to(code, 'UTF8')), 'hex')
  order by updated_at desc
  limit 1
$$;

revoke all on function public.restore_backup(text) from public, anon;
grant execute on function public.restore_backup(text) to authenticated;
