-- Informasi metode pembayaran pada katalog online publik (tambahan Fase 1).
-- Kompatibel dengan versi aplikasi sebelumnya.

alter table profiles
  add column catalog_payment_methods text[] not null default array['cash']::text[]
    check (catalog_payment_methods <@ array['cash', 'qris', 'transfer']::text[]),
  add column catalog_qris_url text,
  add column catalog_transfer_info text;

grant update (catalog_payment_methods, catalog_qris_url, catalog_transfer_info) on profiles to authenticated;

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

  select
    id,
    store_name,
    address,
    slug,
    whatsapp,
    catalog_note,
    catalog_payment_methods,
    catalog_qris_url,
    catalog_transfer_info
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
      'note', v_store.catalog_note,
      'payment_methods', v_store.catalog_payment_methods,
      'qris_url', v_store.catalog_qris_url,
      'transfer_info', v_store.catalog_transfer_info
    ),
    'products', v_products
  );
end;
$$;

revoke execute on function get_public_catalog(text) from public;
grant execute on function get_public_catalog(text) to anon, authenticated;
