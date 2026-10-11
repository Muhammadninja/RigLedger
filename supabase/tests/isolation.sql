\set ON_ERROR_STOP on
create function pg_temp.assert_true(ok boolean, message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL: %', message; end if; end $$;
create function pg_temp.assert_denied(statement text) returns void language plpgsql as $$
begin
    begin execute statement; exception when insufficient_privilege then return; end;
    raise exception 'FAIL: unauthorized write succeeded';
end $$;

-- Admin fixture setup only; assertions below run as non-bypass authenticated/anon roles.
insert into public.profiles(id, driver_type, work_period_start, compensation_type) values
 ('11111111-1111-4111-8111-111111111111','Owner operator','M','perMile'),
 ('22222222-2222-4222-8222-222222222222','Owner operator','M','perMile');
insert into public.fixed_expenses values ('11111111-1111-4111-8111-111111111111','{}'), ('22222222-2222-4222-8222-222222222222','{}');
insert into public.trips(id,user_id,name,date,expenses) values
 ('trip-a','11111111-1111-4111-8111-111111111111','A',now(),'[{"id":"a-expense","amount":10}]'),
 ('trip-b','22222222-2222-4222-8222-222222222222','B',now(),'[{"id":"b-expense","amount":20}]');
insert into storage.objects values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','receipts','11111111-1111-4111-8111-111111111111/a.jpg','11111111-1111-4111-8111-111111111111'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','receipts','22222222-2222-4222-8222-222222222222/b.jpg','22222222-2222-4222-8222-222222222222');

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select pg_temp.assert_true((select count(*) = 1 from public.trips), 'A reads only A trips/expenses');
select pg_temp.assert_true((select count(*) = 1 from public.profiles), 'A reads only A profile');
select pg_temp.assert_true((select count(*) = 1 from public.fixed_expenses), 'A reads only A fixed expenses');
select pg_temp.assert_true((select count(*) = 1 from storage.objects), 'A reads only A receipts');
select pg_temp.assert_denied($q$insert into public.trips(id,user_id,name,date) values ('spoof','22222222-2222-4222-8222-222222222222','bad',now())$q$);
select pg_temp.assert_denied($q$update public.trips set user_id = '22222222-2222-4222-8222-222222222222' where id = 'trip-a'$q$);
select pg_temp.assert_denied($q$insert into public.profiles(id, driver_type, work_period_start, compensation_type) values ('22222222-2222-4222-8222-222222222222','Company driver','M','perMile')$q$);
select pg_temp.assert_denied($q$insert into public.fixed_expenses values ('22222222-2222-4222-8222-222222222222','{}')$q$);
select pg_temp.assert_denied($q$insert into storage.objects values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','receipts','22222222-2222-4222-8222-222222222222/spoof.jpg','22222222-2222-4222-8222-222222222222')$q$);
select pg_temp.assert_denied($q$insert into storage.objects values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','receipts','22222222-2222-4222-8222-222222222222/spoof.jpg','11111111-1111-4111-8111-111111111111')$q$);
select pg_temp.assert_denied($q$update storage.objects set owner_id='22222222-2222-4222-8222-222222222222' where name like '%/a.jpg'$q$);
with changed as (update public.trips set expenses='[]' where id='trip-b' returning *) select pg_temp.assert_true((select count(*)=0 from changed), 'A cannot update B expenses');
with changed as (delete from public.trips where id='trip-b' returning *) select pg_temp.assert_true((select count(*)=0 from changed), 'A cannot delete B trip');
with changed as (update public.fixed_expenses set data='{"spoof":true}' where id='22222222-2222-4222-8222-222222222222' returning *) select pg_temp.assert_true((select count(*)=0 from changed), 'A cannot update B fixed expenses');
with changed as (delete from public.fixed_expenses where id='22222222-2222-4222-8222-222222222222' returning *) select pg_temp.assert_true((select count(*)=0 from changed), 'A cannot delete B fixed expenses');
with changed as (update public.profiles set company_name='spoof' where id='22222222-2222-4222-8222-222222222222' returning *) select pg_temp.assert_true((select count(*)=0 from changed), 'A cannot update B profile');
with changed as (delete from public.profiles where id='22222222-2222-4222-8222-222222222222' returning *) select pg_temp.assert_true((select count(*)=0 from changed), 'A cannot delete B profile');
with changed as (update storage.objects set name='stolen.jpg' where owner_id='22222222-2222-4222-8222-222222222222' returning *) select pg_temp.assert_true((select count(*)=0 from changed), 'A cannot update B receipt');
with changed as (delete from storage.objects where owner_id='22222222-2222-4222-8222-222222222222' returning *) select pg_temp.assert_true((select count(*)=0 from changed), 'A cannot delete B receipt');
-- Positive controls prove grants are usable for the legitimate owner.
insert into public.trips(id,user_id,name,date) values ('own-test','11111111-1111-4111-8111-111111111111','Own test',now());
with changed as (update public.trips set gross_pay=123.45 where id='own-test' returning *) select pg_temp.assert_true((select count(*)=1 from changed), 'A updates own trip');
with changed as (delete from public.trips where id='own-test' returning *) select pg_temp.assert_true((select count(*)=1 from changed), 'A deletes own trip');
insert into storage.objects values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','receipts','11111111-1111-4111-8111-111111111111/own-test.jpg','11111111-1111-4111-8111-111111111111');
with changed as (update storage.objects set name='11111111-1111-4111-8111-111111111111/renamed.jpg' where id='cccccccc-cccc-4ccc-8ccc-cccccccccccc' returning *) select pg_temp.assert_true((select count(*)=1 from changed), 'A updates own receipt');
with changed as (delete from storage.objects where id='cccccccc-cccc-4ccc-8ccc-cccccccccccc' returning *) select pg_temp.assert_true((select count(*)=1 from changed), 'A deletes own receipt');
rollback;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select pg_temp.assert_true((select array_agg(id)=array['trip-b'] from public.trips), 'B sees only B');
select pg_temp.assert_true((select count(*)=1 from storage.objects), 'B sees only B receipt');
select pg_temp.assert_denied($q$insert into public.trips(id,user_id,name,date) values ('spoof','11111111-1111-4111-8111-111111111111','bad',now())$q$);
with changed as (update public.trips set expenses='[]' where id='trip-a' returning *) select pg_temp.assert_true((select count(*)=0 from changed), 'B cannot update A');
with changed as (delete from public.trips where id='trip-a' returning *) select pg_temp.assert_true((select count(*)=0 from changed), 'B cannot delete A');
select pg_temp.assert_true((select count(*)=1 from public.profiles), 'B sees only B profile');
select pg_temp.assert_true((select count(*)=1 from public.fixed_expenses), 'B sees only B fixed costs');
select pg_temp.assert_denied($q$insert into storage.objects values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','receipts','11111111-1111-4111-8111-111111111111/spoof.jpg','11111111-1111-4111-8111-111111111111')$q$);
with changed as (update storage.objects set name='stolen.jpg' where owner_id='11111111-1111-4111-8111-111111111111' returning *) select pg_temp.assert_true((select count(*)=0 from changed), 'B cannot update A receipt');
with changed as (delete from storage.objects where owner_id='11111111-1111-4111-8111-111111111111' returning *) select pg_temp.assert_true((select count(*)=0 from changed), 'B cannot delete A receipt');
rollback;

begin;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select pg_temp.assert_denied('select * from public.trips');
select pg_temp.assert_denied('select * from public.profiles');
select pg_temp.assert_denied('select * from public.fixed_expenses');
select pg_temp.assert_denied($q$insert into public.trips(id,user_id,name,date) values ('anon-spoof','11111111-1111-4111-8111-111111111111','bad',now())$q$);
select pg_temp.assert_denied($q$update public.trips set expenses='[]'$q$);
select pg_temp.assert_denied('delete from public.trips');
select pg_temp.assert_true((select count(*)=0 from storage.objects), 'anon cannot read receipts despite legacy permissive policy');
select pg_temp.assert_denied($q$insert into storage.objects values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','receipts','11111111-1111-4111-8111-111111111111/spoof.jpg','11111111-1111-4111-8111-111111111111')$q$);
rollback;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '', true);
select pg_temp.assert_true((select count(*)=0 from public.trips), 'authenticated role without an identity cannot read private trips');
select pg_temp.assert_denied($q$insert into public.trips(id,user_id,name,date) values ('no-identity','11111111-1111-4111-8111-111111111111','bad',now())$q$);
rollback;
select 'PASS: local PostgreSQL owner/foreign/anonymous RLS assertions';
