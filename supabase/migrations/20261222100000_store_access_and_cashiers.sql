-- Akun kasir + penutupan celah antar-toko. Kompatibel dengan versi aplikasi sebelumnya.
--
-- Sebelum dijalankan, periksa profil yang mengaku kasir - belum pernah ada alur resmi untuk membuatnya:
--   select id, store_name, role, owner_id from profiles where role = 'cashier' or owner_id is not null;

alter table profiles add column display_name text;

-- SECURITY DEFINER supaya bisa dipakai di policy profiles sendiri tanpa rekursi RLS.
create or replace function current_store_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select case when role = 'cashier' then owner_id else id end
  from public.profiles where id = auth.uid();
$$;
revoke execute on function current_store_id() from public, anon;
grant execute on function current_store_id() to authenticated;

-- Sebelumnya siapa pun bisa mengubah role/owner_id miliknya sendiri dan menjadi "kasir" toko lain.
revoke update on profiles from anon, authenticated;
grant update (store_name, address, display_name, updated_at) on profiles to authenticated;

drop policy "insert_own_profile" on profiles;
create policy "insert_own_owner_profile" on profiles
  for insert to authenticated
  with check (auth.uid() = id and role = 'owner' and owner_id is null);

-- Kasir perlu nama & alamat toko untuk struk.
create policy "select_employer_profile" on profiles
  for select to authenticated using (id = (select current_store_id()));

create policy "select_store_products" on products
  for select to authenticated using (user_id = (select current_store_id()));

-- Sebelumnya cukup mengisi cashier_id = diri sendiri untuk menyisipkan transaksi ke toko mana pun.
drop policy "insert_own_transactions" on transactions;
create policy "insert_store_transactions" on transactions
  for insert to authenticated
  with check (
    user_id = (select current_store_id())
    and (user_id = auth.uid() or cashier_id = auth.uid())
  );

create or replace function decrement_stock(p_product_id uuid, p_qty integer)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_qty is null or p_qty <= 0 then
    return false; -- qty negatif akan menambah stok
  end if;

  update public.products set stock = stock - p_qty
  where id = p_product_id and user_id = public.current_store_id() and stock >= p_qty;
  return found;
end;
$$;
revoke execute on function decrement_stock(uuid, integer) from public, anon;
grant execute on function decrement_stock(uuid, integer) to authenticated;

-- Satu undangan aktif per toko; membuat undangan baru menggantikan yang lama.
create table cashier_invites (
  owner_id uuid primary key references profiles(id) on delete cascade,
  code text not null unique,
  expires_at timestamptz not null
);
alter table cashier_invites enable row level security;
create policy "select_own_invite" on cashier_invites
  for select to authenticated using (owner_id = auth.uid());

create or replace function create_cashier_invite()
returns table (code text, expires_at timestamptz)
language plpgsql security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'owner') then
    raise exception 'Hanya pemilik toko yang bisa mengundang kasir.';
  end if;

  return query
  insert into public.cashier_invites as i (owner_id, code, expires_at)
  values (
    auth.uid(),
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    now() + interval '24 hours'
  )
  on conflict (owner_id) do update set code = excluded.code, expires_at = excluded.expires_at
  returning i.code, i.expires_at;
end;
$$;
revoke execute on function create_cashier_invite() from public, anon;
grant execute on function create_cashier_invite() to authenticated;

create or replace function join_store(p_code text, p_display_name text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if auth.uid() is null then
    raise exception 'Silakan masuk terlebih dahulu.';
  end if;
  if coalesce(trim(p_display_name), '') = '' then
    raise exception 'Nama kasir wajib diisi.';
  end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'Akun ini sudah terhubung ke sebuah toko.';
  end if;

  delete from public.cashier_invites
  where code = upper(trim(p_code)) and expires_at > now()
  returning owner_id into v_owner;

  if v_owner is null then
    raise exception 'Kode undangan salah atau sudah kedaluwarsa.';
  end if;

  insert into public.profiles (id, store_name, role, owner_id, display_name)
  select auth.uid(), store_name, 'cashier', id, trim(p_display_name)
  from public.profiles where id = v_owner;
end;
$$;
revoke execute on function join_store(text, text) from public, anon;
grant execute on function join_store(text, text) to authenticated;

create or replace function remove_cashier(p_cashier_id uuid)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.profiles
  where id = p_cashier_id and owner_id = auth.uid() and role = 'cashier';
  return found;
end;
$$;
revoke execute on function remove_cashier(uuid) from public, anon;
grant execute on function remove_cashier(uuid) to authenticated;
