\set ON_ERROR_STOP on
create function pg_temp.assert_true(ok boolean, message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL: %', message; end if; end $$;
create function pg_temp.assert_denied(statement text) returns void language plpgsql as $$
begin
    begin execute statement; exception when insufficient_privilege then return; end;
    raise exception 'FAIL: unauthorized write succeeded';
end $$;
create function pg_temp.assert_rejected(statement text) returns void language plpgsql as $$
begin
    begin execute statement; exception when others then return; end;
    raise exception 'FAIL: invalid write succeeded';
end $$;

insert into public.standalone_expenses(id,user_id,date,amount,type,details) values
 ('receipt-a','11111111-1111-4111-8111-111111111111',now(),120,'fuel','{"fuelType":"Diesel","dieselAmount":100,"defAmount":20}'),
 ('receipt-b','22222222-2222-4222-8222-222222222222',now(),50,'toll','{}');
insert into public.driver_details(id,data) values
 ('11111111-1111-4111-8111-111111111111','{"firstName":"A"}'),
 ('22222222-2222-4222-8222-222222222222','{"firstName":"B"}');

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select pg_temp.assert_true((select count(*) = 1 from public.standalone_expenses),'A sees only own receipt');
select pg_temp.assert_true((select count(*) = 1 from public.driver_details),'A sees only own personal details');
select pg_temp.assert_denied($q$insert into public.standalone_expenses(id,user_id,date,amount,type) values ('spoof','22222222-2222-4222-8222-222222222222',now(),1,'fuel')$q$);
select pg_temp.assert_denied($q$update public.standalone_expenses set user_id='22222222-2222-4222-8222-222222222222' where id='receipt-a'$q$);
select pg_temp.assert_rejected($q$insert into public.standalone_expenses(id,user_id,date,amount,type,details) values ('bad-total','11111111-1111-4111-8111-111111111111',now(),999,'fuel','{"fuelType":"Diesel","dieselAmount":100,"defAmount":20}')$q$);
update public.standalone_expenses set mutation_id='one', details='{"description":"edited"}' where id='receipt-a' and revision=1;
select pg_temp.assert_true((select revision=2 from public.standalone_expenses where id='receipt-a'),'server advances revision');
with stale as (update public.standalone_expenses set amount=999 where id='receipt-a' and revision=1 returning id)
select pg_temp.assert_true((select count(*)=0 from stale),'stale update cannot overwrite newer receipt');
update public.standalone_expenses set deleted_at=now() where id='receipt-a' and revision=2;
select pg_temp.assert_rejected($q$update public.standalone_expenses set deleted_at=null where id='receipt-a'$q$);
select pg_temp.assert_true((select revision=3 and deleted_at is not null from public.standalone_expenses where id='receipt-a'),'tombstone retains revision');
select pg_temp.assert_true((select count(*)=0 from public.standalone_expenses where id='receipt-b'),'foreign receipt remains invisible');
rollback;

begin;
set local role anon;
select pg_temp.assert_denied('select * from public.standalone_expenses');
select pg_temp.assert_denied('select * from public.driver_details');
rollback;
select 'PASS: cloud ledger RLS, receipt validation, revisions and tombstones';
