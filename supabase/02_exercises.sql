-- 02 · Exercise library
-- Global exercises have owner = null (seeded by 07). Users can add their own (owner = their id).

create table if not exists public.exercises (
  id                text primary key,
  owner             uuid references auth.users (id) on delete cascade,
  name              text not null,
  equipment         text not null check (equipment in ('barbell','dumbbell','machine','cable','bodyweight','kettlebell','other')),
  primary_muscles   text[] not null default '{}',
  secondary_muscles text[] not null default '{}',
  created_at        timestamptz not null default now()
);

create index if not exists exercises_owner_idx on public.exercises (owner);

alter table public.exercises enable row level security;

drop policy if exists "exercises: read global + own" on public.exercises;
create policy "exercises: read global + own" on public.exercises
  for select to authenticated
  using (owner is null or owner = (select auth.uid()));

drop policy if exists "exercises: write own" on public.exercises;
create policy "exercises: write own" on public.exercises
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));
