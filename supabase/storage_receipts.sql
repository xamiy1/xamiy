-- XAMİY Storage: receipts bucket + owner-scoped policies (Batch Q, obs 18).
-- Codifies the live configuration so it is reproducible from the repo.
-- Idempotent: safe to re-run. The bucket is PRIVATE; client objects live
-- under <auth.uid()>/<txid>.jpg and every operation is scoped to the owner
-- folder via storage.foldername(name)[1] = auth.uid().
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do update set public = false;

drop policy if exists "receipts own read" on storage.objects;
create policy "receipts own read" on storage.objects
  for select to authenticated
  using ((bucket_id = 'receipts') and ((storage.foldername(name))[1] = (auth.uid())::text));

drop policy if exists "receipts own write" on storage.objects;
create policy "receipts own write" on storage.objects
  for insert to authenticated
  with check ((bucket_id = 'receipts') and ((storage.foldername(name))[1] = (auth.uid())::text));

drop policy if exists "receipts own update" on storage.objects;
create policy "receipts own update" on storage.objects
  for update to authenticated
  using ((bucket_id = 'receipts') and ((storage.foldername(name))[1] = (auth.uid())::text))
  with check ((bucket_id = 'receipts') and ((storage.foldername(name))[1] = (auth.uid())::text));

drop policy if exists "receipts own delete" on storage.objects;
create policy "receipts own delete" on storage.objects
  for delete to authenticated
  using ((bucket_id = 'receipts') and ((storage.foldername(name))[1] = (auth.uid())::text));
