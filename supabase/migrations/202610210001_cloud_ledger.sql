-- Additive migration: existing tables and tester records are preserved.
begin;
alter table public.profiles add column if not exists work_started_at date;
create table if not exists public.standalone_expenses (
    id text primary key,
    user_id uuid not null references auth.users(id) on delete cascade,
    date timestamptz not null,
    work_week_start date,
    amount numeric(14,2) not null check (amount > 0),
    type text not null check (type in ('violation','late_fee','fuel','toll','other')),
    details jsonb not null default '{}' check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 65536),
    deleted_at timestamptz,
    revision bigint not null default 1 check (revision > 0),
    mutation_id text,
    updated_at timestamptz not null default now()
);
create index if not exists standalone_owner_date on public.standalone_expenses(user_id, date desc);
create index if not exists standalone_owner_id on public.standalone_expenses(user_id, id);
create index if not exists trips_owner_id on public.trips(user_id, id);
create or replace function public.valid_receipt(details jsonb, total numeric) returns boolean
language plpgsql immutable security invoker set search_path = '' as $$
begin
    if details ? 'defAmount' then
        return coalesce(details->>'fuelType' = 'Diesel'
            and jsonb_typeof(details->'defAmount') = 'number'
            and jsonb_typeof(details->'dieselAmount') = 'number'
            and (details->>'defAmount')::numeric > 0
            and (details->>'dieselAmount')::numeric > 0
            and (details->>'defAmount')::numeric + (details->>'dieselAmount')::numeric = total, false);
    end if;
    return true;
exception when others then return false;
end;
$$;
alter table public.standalone_expenses add constraint standalone_receipt_total check (public.valid_receipt(details, amount));
grant execute on function public.valid_receipt(jsonb,numeric) to authenticated;
create table if not exists public.driver_details (
    id uuid primary key references auth.users(id) on delete cascade,
    data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 16384),
    revision bigint not null default 1 check (revision > 0),
    mutation_id text,
    updated_at timestamptz not null default now()
);
alter table public.trips add column if not exists deleted_at timestamptz;
alter table public.trips add column if not exists work_week_start date;
alter table public.trips add column if not exists revision bigint not null default 1;
alter table public.trips add column if not exists mutation_id text;
alter table public.trips add column if not exists updated_at timestamptz not null default now();
alter table public.profiles add column if not exists revision bigint not null default 1;
alter table public.profiles add column if not exists mutation_id text;
alter table public.fixed_expenses add column if not exists revision bigint not null default 1;
alter table public.fixed_expenses add column if not exists mutation_id text;

alter table public.standalone_expenses enable row level security;
alter table public.standalone_expenses force row level security;
alter table public.driver_details enable row level security;
alter table public.driver_details force row level security;
revoke all on public.standalone_expenses, public.driver_details from public, anon;
grant select, insert, update, delete on public.standalone_expenses, public.driver_details to authenticated;
create policy standalone_owner on public.standalone_expenses for all to authenticated
    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy standalone_guard on public.standalone_expenses as restrictive for all to authenticated
    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy details_owner on public.driver_details for all to authenticated
    using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy details_guard on public.driver_details as restrictive for all to authenticated
    using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Every writer advances the version, including older app versions. New clients
-- use revision in their UPDATE predicate to detect concurrent device edits.
create or replace function public.advance_ledger_revision() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
    if new.id is distinct from old.id then raise exception 'Record identity cannot change'; end if;
    if tg_table_name in ('trips','standalone_expenses') then
        if new.user_id is distinct from old.user_id then raise exception 'Record owner cannot change' using errcode = '42501'; end if;
        if old.deleted_at is not null and new.deleted_at is null then raise exception 'Deleted record cannot be restored by a stale client'; end if;
    end if;
    new.revision := old.revision + 1;
    new.updated_at := now();
    return new;
end;
$$;
revoke all on function public.advance_ledger_revision() from public, anon, authenticated;
create trigger trips_revision before update on public.trips for each row execute function public.advance_ledger_revision();
create trigger profiles_revision before update on public.profiles for each row execute function public.advance_ledger_revision();
create trigger fixed_revision before update on public.fixed_expenses for each row execute function public.advance_ledger_revision();
create trigger standalone_revision before update on public.standalone_expenses for each row execute function public.advance_ledger_revision();
create trigger details_revision before update on public.driver_details for each row execute function public.advance_ledger_revision();
notify pgrst, 'reload schema';
commit;
