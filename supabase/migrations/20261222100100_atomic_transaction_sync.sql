-- Sinkronisasi transaksi dalam satu langkah atomik: simpan transaksi dan potong stok bersama-sama,
-- sehingga pengiriman ulang setelah koneksi putus tidak memotong stok dua kali.

alter table transactions add column cash_received numeric(12,2) check (cash_received >= 0);
alter table transactions add column cashier_name text; -- disalin saat sync, tetap terbaca setelah kasir dihapus
-- Produk yang stoknya benar-benar terpotong. null = transaksi dari versi lama, dianggap terpotong semua.
alter table transactions add column stock_deducted uuid[];

-- p_deducted: produk yang stoknya sudah dipotong lewat decrement_stock oleh aplikasi versi lama.
create or replace function sync_transaction(p_transaction jsonb, p_deducted uuid[] default '{}')
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id uuid := (p_transaction->>'id')::uuid;
  v_store uuid := public.current_store_id();
  v_items jsonb := p_transaction->'items';
  v_cashier uuid;
  v_cashier_name text;
  v_deducted uuid[] := '{}';
  v_status text := 'synced';
  v_item record;
begin
  if v_store is null or (p_transaction->>'user_id')::uuid is distinct from v_store then
    raise exception 'Akun ini tidak berhak mencatat transaksi untuk toko tersebut.' using errcode = '42501';
  end if;

  if jsonb_typeof(v_items) is distinct from 'array' or jsonb_array_length(v_items) = 0 or exists (
    select 1 from jsonb_to_recordset(v_items) as x(product_id uuid, name text, price numeric, qty int)
    where x.product_id is null or x.name is null or x.price is null or x.price < 0 or x.qty is null or x.qty <= 0
  ) then
    raise exception 'Isi transaksi tidak valid.' using errcode = '22023';
  end if;

  -- Kasir selalu dicatat sebagai dirinya sendiri; pemilik boleh mengirimkan transaksi kasirnya.
  select id, display_name into v_cashier, v_cashier_name
  from public.profiles
  where role = 'cashier' and owner_id = v_store
    and id = case when auth.uid() = v_store then (p_transaction->>'cashier_id')::uuid else auth.uid() end;

  insert into public.transactions (
    id, user_id, cashier_id, cashier_name, total_amount, discount_amount, shipping_amount,
    payment_method, cash_received, items, client_created_at
  ) values (
    v_id, v_store, v_cashier, v_cashier_name,
    (p_transaction->>'total_amount')::numeric,
    coalesce((p_transaction->>'discount_amount')::numeric, 0),
    coalesce((p_transaction->>'shipping_amount')::numeric, 0),
    coalesce(p_transaction->>'payment_method', 'cash'),
    (p_transaction->>'cash_received')::numeric,
    v_items,
    (p_transaction->>'client_created_at')::timestamptz
  )
  on conflict (id) do nothing;

  if not found then
    -- Sudah pernah masuk: balasan sebelumnya hilang di jalan. Stok tidak disentuh lagi.
    select sync_status into v_status from public.transactions where id = v_id and user_id = v_store;
    if v_status is null then
      raise exception 'ID transaksi sudah dipakai.' using errcode = '23505';
    end if;
    return v_status;
  end if;

  -- Urutan tetap mencegah deadlock antara dua kasir yang menjual produk yang sama.
  for v_item in
    select x.product_id, sum(x.qty)::int as qty
    from jsonb_to_recordset(v_items) as x(product_id uuid, qty int)
    group by x.product_id order by x.product_id
  loop
    if v_item.product_id = any (p_deducted) then
      v_deducted := v_deducted || v_item.product_id;
      continue;
    end if;

    update public.products set stock = stock - v_item.qty
    where id = v_item.product_id and user_id = v_store and stock >= v_item.qty;

    if found then
      v_deducted := v_deducted || v_item.product_id;
    else
      v_status := 'needs_review';
    end if;
  end loop;

  update public.transactions set sync_status = v_status, stock_deducted = v_deducted where id = v_id;
  return v_status;
end;
$$;
revoke execute on function sync_transaction(jsonb, uuid[]) from public, anon;
grant execute on function sync_transaction(jsonb, uuid[]) to authenticated;

-- Hanya pemilik yang boleh membatalkan, dan hanya stok yang dulu terpotong yang dikembalikan.
create or replace function void_transaction(p_transaction_id uuid)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  v_tx public.transactions%rowtype;
  v_item record;
begin
  select * into v_tx from public.transactions
  where id = p_transaction_id and user_id = auth.uid() and voided_at is null
  for update;

  if not found or public.current_store_id() is distinct from auth.uid() then
    return false;
  end if;

  for v_item in
    select x.product_id, sum(x.qty)::int as qty
    from jsonb_to_recordset(v_tx.items) as x(product_id uuid, qty int)
    group by x.product_id order by x.product_id
  loop
    if v_tx.stock_deducted is null or v_item.product_id = any (v_tx.stock_deducted) then
      update public.products set stock = stock + v_item.qty
      where id = v_item.product_id and user_id = v_tx.user_id;
    end if;
  end loop;

  update public.transactions set voided_at = now(), voided_by = auth.uid() where id = p_transaction_id;
  return true;
end;
$$;
revoke execute on function void_transaction(uuid) from public, anon;
grant execute on function void_transaction(uuid) to authenticated;
