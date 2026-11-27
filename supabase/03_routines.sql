-- 03 · Routines (saved workouts) and their exercises

create table if not exists public.routines (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null references auth.users (id) on delete cascade,
  name        text not null,
  color       text not null default 'yellow',
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.routine_exercises (
  id          uuid primary key default gen_random_uuid(),
  routine_id  uuid not null references public.routines (id) on delete cascade,
  exercise_id text not null references public.exercises (id),
  position    integer not null default 0,
  sets        smallint not null default 3 check (sets between 1 and 20),
  reps        smallint not null default 10 check (reps between 1 and 100)
);

create index if not exists routines_owner_idx on public.routines (owner);
create index if not exists routine_exercises_routine_idx on public.routine_exercises (routine_id);

drop trigger if exists routines_touch on public.routines;
create trigger routines_touch before update on public.routines
  for each row execute function public.touch_updated_at();

alter table public.routines enable row level security;
alter table public.routine_exercises enable row level security;

drop policy if exists "routines: own" on public.routines;
create policy "routines: own" on public.routines
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

drop policy if exists "routine_exercises: via own routine" on public.routine_exercises;
create policy "routine_exercises: via own routine" on public.routine_exercises
  for all to authenticated
  using (exists (select 1 from public.routines r where r.id = routine_id and r.owner = (select auth.uid())))
  with check (exists (select 1 from public.routines r where r.id = routine_id and r.owner = (select auth.uid())));
