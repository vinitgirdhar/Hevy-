-- 04 · Logged sessions → exercises → sets

create table if not exists public.sessions (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null references auth.users (id) on delete cascade,
  routine_id  uuid references public.routines (id) on delete set null,
  name        text not null,
  started_at  timestamptz not null,
  ended_at    timestamptz,
  created_at  timestamptz not null default now()
);

create table if not exists public.session_exercises (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.sessions (id) on delete cascade,
  exercise_id text not null references public.exercises (id),
  position    integer not null default 0
);

create table if not exists public.sets (
  id                  uuid primary key default gen_random_uuid(),
  session_exercise_id uuid not null references public.session_exercises (id) on delete cascade,
  position            integer not null default 0,
  weight_kg           numeric(6,2) not null default 0 check (weight_kg >= 0),
  reps                smallint not null check (reps >= 0),
  warmup              boolean not null default false,
  tag                 text check (tag in ('drop', 'failure')),
  note                text check (char_length(note) <= 200),
  completed_at        timestamptz
);

create index if not exists sessions_owner_started_idx on public.sessions (owner, started_at desc);
create index if not exists session_exercises_session_idx on public.session_exercises (session_id);
create index if not exists sets_session_exercise_idx on public.sets (session_exercise_id);

alter table public.sessions enable row level security;
alter table public.session_exercises enable row level security;
alter table public.sets enable row level security;

drop policy if exists "sessions: own" on public.sessions;
create policy "sessions: own" on public.sessions
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));

drop policy if exists "session_exercises: via own session" on public.session_exercises;
create policy "session_exercises: via own session" on public.session_exercises
  for all to authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id and s.owner = (select auth.uid())))
  with check (exists (select 1 from public.sessions s where s.id = session_id and s.owner = (select auth.uid())));

drop policy if exists "sets: via own session" on public.sets;
create policy "sets: via own session" on public.sets
  for all to authenticated
  using (exists (
    select 1 from public.session_exercises se join public.sessions s on s.id = se.session_id
    where se.id = session_exercise_id and s.owner = (select auth.uid())))
  with check (exists (
    select 1 from public.session_exercises se join public.sessions s on s.id = se.session_id
    where se.id = session_exercise_id and s.owner = (select auth.uid())));
