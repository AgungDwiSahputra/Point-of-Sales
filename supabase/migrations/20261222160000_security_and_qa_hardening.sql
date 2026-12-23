-- Hardening keamanan & QA kritis (validasi URL https, min 1 metode bayar,
-- cabut direct INSERT transactions, lock rate-limit, proteksi status final, items server).

-- 1. Pastikan URL gambar & QRIS hanya boleh menggunakan protokol https://.
update profiles set catalog_qris_url = null
where catalog_qris_url is not null and catalog_qris_url !~* '^https://';

update products set image_url = null
where image_url is not null and image_url !~* '^https://';

alter table profiles
  drop constraint if exists profiles_catalog_qris_url_https,
  add constraint profiles_catalog_qris_url_https
    check (catalog_qris_url is null or catalog_qris_url ~* '^https://');

alter table products
  drop constraint if exists products_image_url_https,
  add constraint products_image_url_https
    check (image_url is null or image_url ~* '^https://');

-- 2. Pastikan katalog selalu memiliki minimal 1 metode pembayaran.
update profiles set catalog_payment_methods = array['cash']::text[]
where cardinality(catalog_payment_methods) = 0;

alter table profiles
  drop constraint if exists profiles_catalog_payment_methods_nonempty,
  add constraint profiles_catalog_payment_methods_nonempty
    check (cardinality(catalog_payment_methods) >= 1);

-- 3. Tutup direct INSERT pada tabel transactions: semua pencatatan wajib lewat RPC sync_transaction.
revoke insert on transactions from anon, authenticated;
drop policy if exists "insert_store_transactions" on transactions;
drop policy if exists "insert_own_transactions" on transactions;

-- 4. Cegah status final (done / cancelled) diubah mundur.
create or replace function touch_online_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('done', 'cancelled') and new.status is distinct from old.status then
    raise exception 'Pesanan yang sudah selesai atau dibatalkan tidak bisa diubah statusnya.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 5. Tambah advisory lock per toko agar rate-limit aman dari request paralel,
--    dan kembalikan daftar items hasil hitung server untuk teks konfirmasi WA.
create or replace function submit_online_order(p_slug text, p_customer jsonb, p_items jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_store record;
  v_name text := trim(coalesce(p_customer->>'name', ''));
  v_phone text := regexp_replace(coalesce(p_customer->>'phone', ''), '\D', '', 'g');
  v_address text := nullif(trim(coalesce(p_customer->>'address', '')), '');
  v_note text := nullif(trim(coalesce(p_customer->>'note', '')), '');
  v_payment text := nullif(trim(coalesce(p_customer->>'payment_method', '')), '');
  v_items jsonb := '[]'::jsonb;
  v_total numeric(12,2) := 0;
  v_count int;
  v_item record;
  v_id uuid;
begin
  select id, catalog_payment_methods into v_store
  from public.profiles
  where role = 'owner' and catalog_enabled = true and slug = lower(trim(coalesce(p_slug, '')));
  if not found then
    raise exception 'Toko tidak ditemukan atau katalog sedang tidak aktif.';
  end if;

  -- Serialisasi singkat per toko supaya request paralel tidak menembus batas rate-limit.
  perform pg_advisory_xact_lock(hashtext('online_order:' || v_store.id::text));

  if v_name = '' or length(v_name) > 80 then
    raise exception 'Nama pemesan wajib diisi (maksimal 80 karakter).';
  end if;
  if v_phone like '0%' then
    v_phone := '62' || substr(v_phone, 2);
  end if;
  if v_phone !~ '^[0-9]{8,16}$' then
    raise exception 'Nomor WhatsApp pemesan tidak valid.';
  end if;
  if length(coalesce(v_address, '')) > 300 or length(coalesce(v_note, '')) > 300 then
    raise exception 'Alamat atau catatan terlalu panjang (maksimal 300 karakter).';
  end if;

  if v_payment is null then
    v_payment := coalesce(v_store.catalog_payment_methods[1], 'cash');
  end if;
  if not (v_payment = any (coalesce(v_store.catalog_payment_methods, array['cash']::text[]))) then
    raise exception 'Metode pembayaran tidak tersedia di toko ini.';
  end if;

  -- Anti-spam: per nomor & per toko dalam satu jam terakhir.
  select count(*) into v_count from public.online_orders
  where store_id = v_store.id and customer_phone = v_phone and created_at > now() - interval '1 hour';
  if v_count >= 5 then
    raise exception 'Terlalu banyak pesanan dari nomor ini. Coba lagi nanti atau hubungi toko via WhatsApp.';
  end if;
  select count(*) into v_count from public.online_orders
  where store_id = v_store.id and created_at > now() - interval '1 hour';
  if v_count >= 100 then
    raise exception 'Toko sedang menerima terlalu banyak pesanan. Silakan hubungi toko via WhatsApp.';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array'
    or jsonb_array_length(p_items) = 0
    or jsonb_array_length(p_items) > 30 then
    raise exception 'Pesanan harus berisi 1 sampai 30 produk.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) e
    where jsonb_typeof(e) is distinct from 'object'
      or coalesce(e->>'product_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(e->>'qty', '') !~ '^[0-9]{1,2}$'
      or (e->>'qty')::int < 1
  ) then
    raise exception 'Isi pesanan tidak valid.';
  end if;

  for v_item in
    select x.product_id, sum(x.qty)::int as qty, p.id as found_id, p.name, p.price, p.stock
    from jsonb_to_recordset(p_items) as x(product_id uuid, qty int)
    left join public.products p
      on p.id = x.product_id
      and p.user_id = v_store.id
      and p.is_active = true
      and p.show_in_catalog = true
    group by x.product_id, p.id, p.name, p.price, p.stock
    order by p.name
  loop
    if v_item.found_id is null then
      raise exception 'Ada produk yang sudah tidak tersedia. Muat ulang katalog lalu coba lagi.';
    end if;
    if v_item.qty > 99 then
      raise exception 'Jumlah % maksimal 99.', v_item.name;
    end if;
    if v_item.stock < v_item.qty then
      raise exception 'Stok % tidak mencukupi.', v_item.name;
    end if;

    v_items := v_items || jsonb_build_object(
      'product_id', v_item.product_id,
      'name', v_item.name,
      'price', round(v_item.price)::int,
      'qty', v_item.qty
    );
    v_total := v_total + v_item.price * v_item.qty;
  end loop;

  insert into public.online_orders (
    store_id, customer_name, customer_phone, customer_address, note, payment_method, items, total_amount
  ) values (
    v_store.id, v_name, v_phone, v_address, v_note, v_payment, v_items, v_total
  )
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'total', round(v_total)::int, 'items', v_items);
end;
$$;
