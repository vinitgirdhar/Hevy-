-- 05 · Body metrics log (bodyweight etc. over time)

create table if not exists public.body_metrics (
  id           uuid primary key default gen_random_uuid(),
  owner        uuid not null references auth.users (id) on delete cascade,
  measured_at  date not null default current_date,
  weight_kg    numeric(5,1) check (weight_kg between 25 and 300),
  body_fat_pct numeric(4,1) check (body_fat_pct between 2 and 70),
  unique (owner, measured_at)
);

alter table public.body_metrics enable row level security;

drop policy if exists "body_metrics: own" on public.body_metrics;
create policy "body_metrics: own" on public.body_metrics
  for all to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));
