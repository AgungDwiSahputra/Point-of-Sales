-- Katalog online Fase 2: pesanan dari katalog publik masuk ke aplikasi kasir.
-- Stok TIDAK dipotong saat pesanan dibuat; stok dipotong saat kasir menyelesaikan checkout.
-- Kompatibel dengan versi aplikasi sebelumnya.

create table online_orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references profiles(id) on delete cascade,
  customer_name text not null,
  customer_phone text not null,
  customer_address text,
  note text,
  payment_method text not null default 'cash' check (payment_method in ('cash', 'qris', 'transfer')),
  items jsonb not null, -- [{product_id, name, price, qty}] dihitung server dari tabel products
  total_amount numeric(12,2) not null check (total_amount >= 0),
  status text not null default 'new' check (status in ('new', 'processing', 'done', 'cancelled')),
  transaction_id uuid, -- transaksi kasir hasil pesanan ini (dibuat di klien, bisa belum tersinkron)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_online_orders_store_status on online_orders(store_id, status, created_at desc);
create index idx_online_orders_rate on online_orders(store_id, customer_phone, created_at desc);

alter table online_orders enable row level security;

-- Pembeli (anon) tidak bisa membaca/menulis langsung; hanya lewat submit_online_order.
revoke all on online_orders from anon, authenticated;
grant select on online_orders to authenticated;
grant update (status, transaction_id) on online_orders to authenticated;

create policy "select_store_online_orders" on online_orders
  for select to authenticated using (store_id = (select public.current_store_id()));
create policy "update_store_online_orders" on online_orders
  for update to authenticated
  using (store_id = (select public.current_store_id()))
  with check (store_id = (select public.current_store_id()));

create or replace function touch_online_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger online_orders_touch
  before update on online_orders
  for each row execute function touch_online_order();

-- p_customer: {name, phone, address, note, payment_method}
-- p_items: [{product_id, qty}] - harga & nama selalu diambil dari database.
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
      'price', v_item.price,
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

  return jsonb_build_object('id', v_id, 'total', round(v_total)::int);
end;
$$;

revoke execute on function submit_online_order(text, jsonb, jsonb) from public;
grant execute on function submit_online_order(text, jsonb, jsonb) to anon, authenticated;

-- Notifikasi realtime pesanan baru (dilewati di Postgres lokal tanpa Supabase Realtime).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'online_orders'
    ) then
    alter publication supabase_realtime add table public.online_orders;
  end if;
end $$;
