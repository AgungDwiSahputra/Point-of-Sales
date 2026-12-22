-- Katalog online publik (Fase 1: lihat produk + pesan via WhatsApp).
-- Kompatibel dengan versi aplikasi sebelumnya.

alter table profiles
  add column slug text unique check (slug is null or slug ~ '^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$'),
  add column whatsapp text check (whatsapp is null or whatsapp ~ '^[0-9]{8,16}$'),
  add column catalog_enabled boolean not null default false,
  add column catalog_note text;

grant update (slug, whatsapp, catalog_enabled, catalog_note) on profiles to authenticated;

alter table products
  add column image_url text,
  add column description text,
  add column show_in_catalog boolean not null default true;

-- Hanya mengembalikan data yang aman untuk publik: tanpa user_id, angka stok persis, SKU,
-- produk nonaktif, atau produk yang disembunyikan dari katalog.
create or replace function get_public_catalog(p_slug text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_store record;
  v_products jsonb;
begin
  if p_slug is null or trim(p_slug) = '' then
    return null;
  end if;

  select id, store_name, address, slug, whatsapp, catalog_note
  into v_store
  from public.profiles
  where role = 'owner'
    and catalog_enabled = true
    and slug = lower(trim(p_slug));

  if not found then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'price', round(p.price)::int,
        'image_url', p.image_url,
        'description', p.description,
        'stock_status', case
          when p.stock <= 0 then 'out'
          when p.stock <= 5 then 'low'
          else 'available'
        end
      )
      order by (p.stock <= 0), lower(p.name)
    ),
    '[]'::jsonb
  )
  into v_products
  from public.products p
  where p.user_id = v_store.id
    and p.is_active = true
    and p.show_in_catalog = true;

  return jsonb_build_object(
    'store', jsonb_build_object(
      'name', v_store.store_name,
      'address', v_store.address,
      'slug', v_store.slug,
      'whatsapp', v_store.whatsapp,
      'note', v_store.catalog_note
    ),
    'products', v_products
  );
end;
$$;

revoke execute on function get_public_catalog(text) from public;
grant execute on function get_public_catalog(text) to anon, authenticated;

-- Bucket foto produk di Supabase Storage (dilewati di Postgres lokal tanpa schema storage).
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'storage' and table_name = 'buckets'
  ) then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'product-images',
      'product-images',
      true,
      2097152,
      array['image/jpeg', 'image/png', 'image/webp']
    )
    on conflict (id) do nothing;

    if not exists (
      select 1 from pg_policies
      where schemaname = 'storage' and tablename = 'objects' and policyname = 'public_read_product_images'
    ) then
      execute $policy$
        create policy "public_read_product_images" on storage.objects
          for select to public
          using (bucket_id = 'product-images')
      $policy$;
    end if;

    if not exists (
      select 1 from pg_policies
      where schemaname = 'storage' and tablename = 'objects' and policyname = 'owner_insert_product_images'
    ) then
      execute $policy$
        create policy "owner_insert_product_images" on storage.objects
          for insert to authenticated
          with check (
            bucket_id = 'product-images'
            and (storage.foldername(name))[1] = auth.uid()::text
            and exists (select 1 from public.profiles where id = auth.uid() and role = 'owner')
          )
      $policy$;
    end if;

    if not exists (
      select 1 from pg_policies
      where schemaname = 'storage' and tablename = 'objects' and policyname = 'owner_update_product_images'
    ) then
      execute $policy$
        create policy "owner_update_product_images" on storage.objects
          for update to authenticated
          using (
            bucket_id = 'product-images'
            and (storage.foldername(name))[1] = auth.uid()::text
            and exists (select 1 from public.profiles where id = auth.uid() and role = 'owner')
          )
      $policy$;
    end if;

    if not exists (
      select 1 from pg_policies
      where schemaname = 'storage' and tablename = 'objects' and policyname = 'owner_delete_product_images'
    ) then
      execute $policy$
        create policy "owner_delete_product_images" on storage.objects
          for delete to authenticated
          using (
            bucket_id = 'product-images'
            and (storage.foldername(name))[1] = auth.uid()::text
            and exists (select 1 from public.profiles where id = auth.uid() and role = 'owner')
          )
      $policy$;
    end if;
  end if;
end $$;
