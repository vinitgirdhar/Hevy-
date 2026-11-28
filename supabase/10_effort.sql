-- 10 · To-failure sets
-- Sets can record how close to failure they went (1 = 4+ reps left … 5 = failure) instead of reps.
-- Which exercises you log "to failure" is a personal choice, so it lives on your profile
-- (global exercises are shared rows). Safe to re-run.

alter table public.sets
  add column if not exists effort smallint;

alter table public.sets drop constraint if exists sets_effort_check;
alter table public.sets add constraint sets_effort_check check (effort is null or effort between 1 and 5);

alter table public.profiles
  add column if not exists failure_exercises text[] not null default '{}';
