-- ADDITIVE. Inspect migration history and schema before applying to a disposable
-- project. This task must not apply this file to a working project.
begin;
alter table public.trips add column if not exists financial_data jsonb not null default '{}';
alter table public.trips add constraint trips_financial_object check (
    jsonb_typeof(financial_data) = 'object' and octet_length(financial_data::text) <= 16384
    and (not financial_data ? 'grossPayMeaning' or financial_data->>'grossPayMeaning' in ('carrierRevenue','driverEarnings','unknown'))
    and (not financial_data ? 'payableMiles' or (jsonb_typeof(financial_data->'payableMiles') = 'number' and (financial_data->>'payableMiles')::numeric >= 0))
);
-- Preserve legacy values and JSON details. No historical meaning/rates inferred.
alter table public.standalone_expenses drop constraint standalone_expenses_type_check;
alter table public.standalone_expenses add constraint standalone_expenses_type_check check
(type in ('violation','late_fee','fuel','toll','other','repair','maintenance','parking','wash','scales','meals','lodging','lease','insurance'));
create index if not exists trips_owner_week on public.trips(user_id, work_week_start);
create index if not exists expenses_owner_week on public.standalone_expenses(user_id, work_week_start);

create table public.receipt_metadata (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    object_path text not null unique,
    expense_id text not null,
    trip_id text,
    mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp','application/pdf')),
    byte_size bigint not null check (byte_size between 1 and 10485760),
    created_at timestamptz not null default now(),
    check (split_part(object_path, '/', 1) = user_id::text)
);
create index receipt_owner_expense on public.receipt_metadata(user_id, expense_id);
alter table public.receipt_metadata enable row level security;
alter table public.receipt_metadata force row level security;
revoke all on public.receipt_metadata from public, anon;
grant select, insert, delete on public.receipt_metadata to authenticated;
create policy receipt_metadata_owner on public.receipt_metadata for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy receipt_metadata_guard on public.receipt_metadata as restrictive for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- Enforce an owned parent on insert, including expenses embedded in trips.
create function public.receipt_parent_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
    if new.trip_id is null then
        if not exists (select 1 from public.standalone_expenses where id = new.expense_id and user_id = new.user_id and deleted_at is null) then raise exception 'Expense unavailable'; end if;
    else
        if not exists (select 1 from public.trips t where t.id = new.trip_id and t.user_id = new.user_id and deleted_at is null and exists (select 1 from jsonb_array_elements(t.expenses) e where e->>'id' = new.expense_id)) then raise exception 'Trip expense unavailable'; end if;
    end if;
    return new;
end; $$;
create trigger receipt_parent before insert on public.receipt_metadata for each row execute function public.receipt_parent_guard();
update storage.buckets set file_size_limit = 10485760, allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf'] where id = 'receipts';

-- Provider-independent, server-owned access. No client writable premium flag.
create table public.entitlements (
    user_id uuid primary key references auth.users(id) on delete cascade,
    status text not null check (status in ('active','canceled','expired','revoked')),
    valid_until timestamptz not null,
    provider text not null,
    provider_customer_id text,
    updated_at timestamptz not null default now()
);
create table public.payment_events (
    provider text not null,
    event_id text not null,
    occurred_at timestamptz not null,
    processed_at timestamptz not null default now(),
    primary key(provider, event_id)
);
alter table public.entitlements enable row level security;
alter table public.entitlements force row level security;
alter table public.payment_events enable row level security;
alter table public.payment_events force row level security;
revoke all on public.entitlements, public.payment_events from public, anon, authenticated;
grant select on public.entitlements to authenticated;
grant all on public.entitlements, public.payment_events to service_role;
create policy entitlement_read on public.entitlements for select to authenticated using (user_id = (select auth.uid()));
create policy entitlement_guard on public.entitlements as restrictive for all to authenticated using (user_id = (select auth.uid())) with check (false);
-- Verified provider adapters call this transaction; duplicate/out-of-order events
-- cannot extend access. No provider adapter is enabled until distribution is chosen.
create function public.apply_entitlement_event(p_provider text, p_event_id text, p_occurred_at timestamptz, p_user_id uuid, p_status text, p_valid_until timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
    insert into public.payment_events(provider,event_id,occurred_at) values(p_provider,p_event_id,p_occurred_at) on conflict do nothing;
    if not found then return false; end if;
    insert into public.entitlements(user_id,status,valid_until,provider,updated_at) values(p_user_id,p_status,p_valid_until,p_provider,p_occurred_at)
    on conflict(user_id) do update set status=excluded.status, valid_until=excluded.valid_until, provider=excluded.provider, updated_at=excluded.updated_at where public.entitlements.updated_at <= excluded.updated_at;
    return true;
end; $$;
revoke all on function public.apply_entitlement_event(text,text,timestamptz,uuid,text,timestamptz) from public, anon, authenticated;
grant execute on function public.apply_entitlement_event(text,text,timestamptz,uuid,text,timestamptz) to service_role;
-- Validate future nested expense writes without rewriting legacy JSON.
create function public.valid_trip_expenses(items jsonb) returns boolean
language plpgsql immutable security invoker set search_path = '' as $$
declare item jsonb; ids text[] := '{}'; amount numeric;
begin
    if jsonb_typeof(items) <> 'array' then return false; end if;
    for item in select value from jsonb_array_elements(items) loop
        if jsonb_typeof(item) <> 'object' or coalesce(item->>'id','') = '' or item->>'id' = any(ids) then return false; end if;
        ids := array_append(ids,item->>'id');
        if jsonb_typeof(item->'amount') is distinct from 'number' then return false; end if;
        amount := (item->>'amount')::numeric;
        if amount <= 0 or amount > 1000000000 or round(amount,2) <> amount then return false; end if;
        if coalesce(item->>'type','') not in ('violation','late_fee','fuel','toll','other','repair','maintenance','parking','wash','scales','meals','lodging','lease','insurance') then return false; end if;
        if not public.valid_receipt(item,amount) then return false; end if;
        if coalesce(item->>'date','') = '' then return false; end if;
        perform (item->>'date')::timestamptz;
    end loop;
    return true;
exception when others then return false;
end; $$;
revoke all on function public.valid_trip_expenses(jsonb) from public, anon;
grant execute on function public.valid_trip_expenses(jsonb) to authenticated;
alter table public.trips add constraint trips_expense_precision check (public.valid_trip_expenses(expenses)) not valid;
-- Preserve tombstones: normal clients cannot physically remove synced records.
revoke delete on public.trips, public.standalone_expenses from authenticated;
notify pgrst, 'reload schema';
commit;
