set role authenticated;
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
do $$ begin
    begin
        insert into public.entitlements(user_id,status,valid_until,provider) values(auth.uid(),'active','2099-01-01','forged');
        raise exception 'Client granted access';
    exception when insufficient_privilege then null; end;
end $$;
do $$ begin
    begin delete from public.standalone_expenses; raise exception 'Hard delete allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select public.apply_entitlement_event('test','one','2026-10-25','11111111-1111-4111-8111-111111111111','active','2026-11-25');
select public.apply_entitlement_event('test','one','2026-10-25','11111111-1111-4111-8111-111111111111','active','2099-11-25');
select public.apply_entitlement_event('test','older','2026-10-24','11111111-1111-4111-8111-111111111111','active','2099-11-25');
do $$ begin
    if (select valid_until from public.entitlements limit 1) <> '2026-11-25'::timestamptz then raise exception 'Duplicate or old event extended access'; end if;
end $$;
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
insert into public.standalone_expenses(id,user_id,date,amount,type) values('metadata-parent',auth.uid(),'2026-10-26',10,'parking');
insert into public.receipt_metadata(user_id,object_path,expense_id,mime_type,byte_size) values(auth.uid(),auth.uid()::text || '/own-file','metadata-parent','image/png',10);
set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
do $$ begin
    if exists(select 1 from public.receipt_metadata) then raise exception 'Foreign metadata readable'; end if;
    if exists(select 1 from public.entitlements) then raise exception 'Foreign entitlement readable'; end if;
    begin
        insert into public.receipt_metadata(user_id,object_path,expense_id,mime_type,byte_size) values('11111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111111/forged','metadata-parent','image/png',10);
        raise exception 'Foreign metadata insert allowed';
    exception when insufficient_privilege then null;
        when raise_exception then if sqlerrm <> 'Expense unavailable' then raise; end if;
    end;
    begin
        insert into public.receipt_metadata(user_id,object_path,expense_id,mime_type,byte_size) values(auth.uid(),auth.uid()::text || '/forged-parent','metadata-parent','image/png',10);
        raise exception 'Foreign parent accepted';
    exception when raise_exception then
        if sqlerrm <> 'Expense unavailable' then raise; end if;
    end;
    begin
        update public.receipt_metadata set byte_size=20;
        raise exception 'Metadata update allowed';
    exception when insufficient_privilege then null; end;
    delete from public.receipt_metadata;
    if found then raise exception 'Foreign metadata deleted'; end if;
end $$;
reset role;

do $$ begin
    if public.valid_trip_expenses('[{"id":"bad","type":"fuel","date":"2026-10-26","amount":1.001}]') then raise exception 'Subcent amount accepted'; end if;
    if public.valid_trip_expenses('[{"id":"bad","type":"fuel","date":"2026-10-26","amount":-10}]') then raise exception 'Negative amount accepted'; end if;
    if not public.valid_trip_expenses('[{"id":"ok","type":"parking","date":"2026-10-26","amount":10.25}]') then raise exception 'Valid amount rejected'; end if;
end $$;
