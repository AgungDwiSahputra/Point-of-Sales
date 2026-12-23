-- Foto bukti pengantaran (opsional) pada pesanan online.
-- Kompatibel dengan versi aplikasi sebelumnya.

alter table online_orders
  add column delivery_proof_url text
    check (delivery_proof_url is null or delivery_proof_url ~* '^https://');

grant update (delivery_proof_url) on online_orders to authenticated;

-- Izinkan pemilik maupun kasir toko mengunggah foto bukti antar ke folder <store_id>/delivery/.
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'storage' and table_name = 'objects'
  ) then
    if not exists (
      select 1 from pg_policies
      where schemaname = 'storage' and tablename = 'objects' and policyname = 'store_insert_delivery_proof'
    ) then
      execute $policy$
        create policy "store_insert_delivery_proof" on storage.objects
          for insert to authenticated
          with check (
            bucket_id = 'product-images'
            and (storage.foldername(name))[1] = (select public.current_store_id())::text
            and (storage.foldername(name))[2] = 'delivery'
          )
      $policy$;
    end if;
  end if;
end $$;
