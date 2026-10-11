-- Optional storage preparation. Receipt upload/download UI is not implemented.
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false);
-- No ON CONFLICT update: never silently change an existing bucket.
create policy receipt_owner_allow on storage.objects for all to authenticated
    using (bucket_id = 'receipts' and owner_id = (select auth.uid())::text
        and split_part(name, '/', 1) = (select auth.uid())::text)
    with check (bucket_id = 'receipts' and owner_id = (select auth.uid())::text
        and split_part(name, '/', 1) = (select auth.uid())::text);
create policy receipt_owner_guard on storage.objects as restrictive for all to authenticated
    using (bucket_id <> 'receipts' or (owner_id = (select auth.uid())::text
        and split_part(name, '/', 1) = (select auth.uid())::text))
    with check (bucket_id <> 'receipts' or (owner_id = (select auth.uid())::text
        and split_part(name, '/', 1) = (select auth.uid())::text));
create policy receipt_anon_guard on storage.objects as restrictive for all to anon
    using (bucket_id <> 'receipts') with check (bucket_id <> 'receipts');
