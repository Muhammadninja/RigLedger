-- Prepared for a fresh Supabase project. Never applied to the existing remote DB by this task.
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    driver_type text not null check (driver_type in ('Company driver', 'Lease driver', 'Owner operator')),
    company_name text not null default '',
    work_period_start text not null check (work_period_start in ('M','T','W','Th','F','Sa','Sun')),
    compensation_type text not null check (compensation_type in ('perMile','percentageFromGross')),
    per_mile_amount numeric check (per_mile_amount >= 0),
    percentage_from_gross numeric check (percentage_from_gross between 0 and 100),
    gross_weekly_income numeric(14,2) check (gross_weekly_income >= 0),
    tax_estimate_rate numeric check (tax_estimate_rate between 0 and 100),
    updated_at timestamptz not null default now()
);
create table if not exists public.fixed_expenses (
    id uuid primary key references auth.users(id) on delete cascade,
    data jsonb not null check (jsonb_typeof(data) = 'object'),
    updated_at timestamptz not null default now()
);
create table if not exists public.trips (
    id text primary key,
    user_id uuid not null references auth.users(id) on delete cascade,
    name text not null check (length(trim(name)) > 0),
    pickup text, destination text, load_number text,
    date timestamptz not null,
    notes text,
    gross_pay numeric(14,2) check (gross_pay >= 0),
    distance_tracking_method text not null default 'manual' check (distance_tracking_method in ('manual','odometer')),
    total_miles numeric not null default 0 check (total_miles >= 0),
    odometer_start numeric check (odometer_start >= 0),
    odometer_end numeric check (odometer_end >= 0),
    expenses jsonb not null default '[]' check (jsonb_typeof(expenses) = 'array'),
    check (odometer_end is null or odometer_start is null or odometer_end >= odometer_start)
);
create index if not exists trips_user_date on public.trips(user_id, date desc);

alter table public.profiles enable row level security;
alter table public.fixed_expenses enable row level security;
alter table public.trips enable row level security;
alter table public.profiles force row level security;
alter table public.fixed_expenses force row level security;
alter table public.trips force row level security;
revoke all on public.profiles, public.fixed_expenses, public.trips from anon, public;
grant select, insert, update, delete on public.profiles, public.fixed_expenses, public.trips to authenticated;

-- A restrictive guard also limits any legacy permissive policy. Audit all policies
-- in an existing DB before adopting this migration; do not assume CREATE TABLE upgrades it.
create policy profiles_owner_allow on public.profiles for all to authenticated
    using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_owner_guard on public.profiles as restrictive for all to authenticated
    using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy fixed_owner_allow on public.fixed_expenses for all to authenticated
    using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy fixed_owner_guard on public.fixed_expenses as restrictive for all to authenticated
    using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy trips_owner_allow on public.trips for all to authenticated
    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy trips_owner_guard on public.trips as restrictive for all to authenticated
    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
