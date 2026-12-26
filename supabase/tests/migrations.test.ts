import { PGlite } from '@electric-sql/pglite';
import { uuid_ossp } from '@electric-sql/pglite/contrib/uuid_ossp';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const OWNER_A = 'aaaaaaaa-0000-4000-8000-000000000000';
const OWNER_B = 'bbbbbbbb-0000-4000-8000-000000000000';
const CASHIER = 'cccccccc-0000-4000-8000-000000000000';
const PRODUCT = 'dddddddd-0000-4000-8000-000000000001';
const PRODUCT_2 = 'dddddddd-0000-4000-8000-000000000002';
const TX = 'eeeeeeee-0000-4000-8000-000000000001';

const migrations = import.meta.glob<string>('../migrations/*.sql', { query: '?raw', import: 'default', eager: true });

const db = new PGlite({ extensions: { uuid_ossp } });

beforeAll(async () => {
  // Tiruan minimal lingkungan Supabase: schema auth, role, dan hak akses bawaan.
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    insert into auth.users values ('${OWNER_A}'), ('${OWNER_B}'), ('${CASHIER}');
  `);
  for (const file of Object.keys(migrations).sort()) await db.exec(migrations[file]);
}, 60_000);

beforeEach(async () => {
  await db.exec(`
    begin;
    insert into profiles (id, store_name) values ('${OWNER_A}', 'Toko A'), ('${OWNER_B}', 'Toko B');
    insert into products (id, user_id, name, price, stock) values
      ('${PRODUCT}', '${OWNER_A}', 'Kopi', 5000, 10), ('${PRODUCT_2}', '${OWNER_A}', 'Teh', 3000, 1);
  `);
});
afterEach(() => db.exec('rollback; reset role;'));

async function as<T = Record<string, unknown>>(uid: string, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec(`savepoint call; set local role authenticated; set local test.uid = '${uid}';`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } catch (error) {
    await db.exec('rollback to savepoint call');
    throw error;
  } finally {
    await db.exec('reset role');
  }
}

async function joinAsCashier(): Promise<void> {
  const [{ code }] = await as<{ code: string }>(OWNER_A, 'select code from create_cashier_invite()');
  await as(CASHIER, 'select join_store($1, $2)', [code.toLowerCase(), 'Sari']);
}

const payload = (overrides: Record<string, unknown> = {}) => ({
  id: TX,
  user_id: OWNER_A,
  total_amount: 10_000,
  payment_method: 'cash',
  cash_received: 20_000,
  items: [{ product_id: PRODUCT, name: 'Kopi', price: 5_000, qty: 2 }],
  client_created_at: '2026-07-15T03:00:00Z',
  ...overrides,
});

async function sync(uid: string, tx: object, deducted: string[] = []): Promise<string> {
  const rows = await as<{ status: string }>(uid, 'select sync_transaction($1::jsonb, $2::uuid[]) as status', [
    JSON.stringify(tx),
    deducted,
  ]);
  return rows[0].status;
}

async function stock(id = PRODUCT): Promise<number> {
  return (await db.query<{ stock: number }>('select stock from products where id = $1', [id])).rows[0].stock;
}

describe('isolasi antar-toko', () => {
  it('toko lain tidak bisa membaca atau mengubah produk', async () => {
    expect(await as(OWNER_B, 'select * from products')).toHaveLength(0);
    await as(OWNER_B, `update products set price = 1 where id = '${PRODUCT}'`);
    const { rows } = await db.query<{ price: string }>(`select price from products where id = '${PRODUCT}'`);
    expect(Number(rows[0].price)).toBe(5000);
  });

  it('menolak direct insert transaksi (wajib lewat sync_transaction) dan lintas toko', async () => {
    await expect(
      as(
        OWNER_B,
        `insert into transactions (id, user_id, cashier_id, total_amount, items, client_created_at)
         values ('${TX}', '${OWNER_A}', '${OWNER_B}', 1, '[]', now())`
      )
    ).rejects.toThrow(/permission denied/);
    await expect(
      as(
        OWNER_A,
        `insert into transactions (id, user_id, total_amount, items, client_created_at)
         values ('${TX}', '${OWNER_A}', 1, '[]', now())`
      )
    ).rejects.toThrow(/permission denied/);
    await expect(sync(OWNER_B, payload())).rejects.toThrow(/tidak berhak/);
  });

  it('pengguna tidak bisa menjadikan dirinya kasir toko lain', async () => {
    await expect(
      as(OWNER_B, `update profiles set role = 'cashier', owner_id = '${OWNER_A}' where id = '${OWNER_B}'`)
    ).rejects.toThrow(/permission denied/);
    await expect(
      as(
        CASHIER,
        `insert into profiles (id, store_name, role, owner_id) values ('${CASHIER}', 'x', 'cashier', '${OWNER_A}')`
      )
    ).rejects.toThrow(/row-level security/);
  });

  it('decrement_stock menolak toko lain dan qty negatif', async () => {
    await as(OWNER_B, `select decrement_stock('${PRODUCT}', 1)`);
    await as(OWNER_A, `select decrement_stock('${PRODUCT}', -5)`);
    expect(await stock()).toBe(10);
  });

  it('pemilik tetap bisa mengubah nama dan alamat tokonya', async () => {
    await as(OWNER_A, `update profiles set store_name = 'Toko Baru', address = 'Jl. X' where id = '${OWNER_A}'`);
    expect(await as(OWNER_A, 'select store_name from profiles')).toEqual([{ store_name: 'Toko Baru' }]);
  });
});

describe('akun kasir', () => {
  it('bergabung lewat undangan, lalu bisa membaca produk tetapi tidak mengubahnya', async () => {
    await joinAsCashier();
    expect(await as(CASHIER, 'select * from products')).toHaveLength(2);
    expect(await as(CASHIER, `select store_name from profiles where id = '${OWNER_A}'`)).toHaveLength(1);
    expect(await as(CASHIER, `update products set price = 1 returning id`)).toHaveLength(0);
  });

  it('undangan hanya berlaku sekali dan tidak bisa dibuat kasir', async () => {
    await joinAsCashier();
    expect(await as(OWNER_A, 'select * from cashier_invites')).toHaveLength(0);
    await expect(as(CASHIER, 'select create_cashier_invite()')).rejects.toThrow(/Hanya pemilik/);
  });

  it('menolak undangan kedaluwarsa', async () => {
    const [{ code }] = await as<{ code: string }>(OWNER_A, 'select code from create_cashier_invite()');
    await db.exec(`update cashier_invites set expires_at = now() - interval '1 minute'`);
    await expect(as(CASHIER, 'select join_store($1, $2)', [code, 'Sari'])).rejects.toThrow(/kedaluwarsa/);
  });

  it('transaksi kasir tercatat atas namanya, dan kasir tidak bisa membatalkannya', async () => {
    await joinAsCashier();
    expect(await sync(CASHIER, payload({ cashier_id: OWNER_B }))).toBe('synced');
    expect(await as(OWNER_A, 'select cashier_id, cashier_name from transactions')).toEqual([
      { cashier_id: CASHIER, cashier_name: 'Sari' },
    ]);
    expect(await as(CASHIER, `select void_transaction('${TX}') as ok`)).toEqual([{ ok: false }]);
  });

  it('hanya pemiliknya yang bisa menghapus kasir, dan aksesnya langsung hilang', async () => {
    await joinAsCashier();
    expect(await as(OWNER_B, `select remove_cashier('${CASHIER}') as ok`)).toEqual([{ ok: false }]);
    expect(await as(OWNER_A, `select remove_cashier('${CASHIER}') as ok`)).toEqual([{ ok: true }]);
    expect(await as(CASHIER, 'select * from products')).toHaveLength(0);
    await expect(sync(CASHIER, payload())).rejects.toThrow(/tidak berhak/);
  });
});

describe('sync_transaction dan void_transaction', () => {
  it('pengiriman ulang tidak memotong stok dua kali dan menyimpan biaya tambahan', async () => {
    expect(
      await sync(OWNER_A, payload({ total_amount: 11_000, extra_fee_amount: 1_000, extra_fee_note: 'Level 5-6' }))
    ).toBe('synced');
    expect(await sync(OWNER_A, payload({ total_amount: 11_000, extra_fee_amount: 1_000 }))).toBe('synced');
    expect(await stock()).toBe(8);
    const rows = await as<{ extra_fee_amount: string; extra_fee_note: string }>(
      OWNER_A,
      `select extra_fee_amount, extra_fee_note from transactions where id = '${TX}'`
    );
    expect(rows).toEqual([{ extra_fee_amount: '1000.00', extra_fee_note: 'Level 5-6' }]);
  });

  it('melewati produk yang sudah dipotong aplikasi versi lama', async () => {
    await sync(OWNER_A, payload(), [PRODUCT]);
    expect(await stock()).toBe(10);
  });

  it('menandai needs_review saat stok kurang, dan pembatalan hanya mengembalikan yang terpotong', async () => {
    const items = [
      { product_id: PRODUCT, name: 'Kopi', price: 5_000, qty: 2 },
      { product_id: PRODUCT_2, name: 'Teh', price: 3_000, qty: 5 },
    ];
    expect(await sync(OWNER_A, payload({ items }))).toBe('needs_review');
    expect([await stock(), await stock(PRODUCT_2)]).toEqual([8, 1]);

    expect(await as(OWNER_A, `select void_transaction('${TX}') as ok`)).toEqual([{ ok: true }]);
    expect(await as(OWNER_A, `select void_transaction('${TX}') as ok`)).toEqual([{ ok: false }]);
    expect([await stock(), await stock(PRODUCT_2)]).toEqual([10, 1]);
  });

  it('transaksi versi lama (stock_deducted null) mengembalikan semua stok saat dibatalkan', async () => {
    await db.exec(
      `insert into transactions (id, user_id, total_amount, items, client_created_at)
       values ('${TX}', '${OWNER_A}', 10000, '[{"product_id":"${PRODUCT}","name":"Kopi","price":5000,"qty":2}]', now())`
    );
    await as(OWNER_A, `select void_transaction('${TX}')`);
    expect(await stock()).toBe(12);
  });

  it.each([[[]], [[{ product_id: PRODUCT, name: 'Kopi', price: 5_000, qty: -1 }]], ['bukan array']])(
    'menolak isi transaksi yang tidak valid: %j',
    async (items) => {
      await expect(sync(OWNER_A, payload({ items }))).rejects.toThrow(/tidak valid/);
    }
  );

  it('anon tidak bisa memanggil fungsi privat', async () => {
    await db.exec('savepoint s; set local role anon');
    await expect(db.query(`select void_transaction('${TX}')`)).rejects.toThrow(/permission denied/);
    await db.exec('rollback to savepoint s');
  });
});

async function asAnon<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec('savepoint anon_call; set local role anon;');
  try {
    return (await db.query<T>(sql, params)).rows;
  } catch (error) {
    await db.exec('rollback to savepoint anon_call');
    throw error;
  } finally {
    await db.exec('reset role');
  }
}

describe('katalog publik', () => {
  it('anon tidak bisa membaca tabel profiles, products, atau transactions secara langsung', async () => {
    expect(await asAnon('select * from profiles')).toHaveLength(0);
    expect(await asAnon('select * from products')).toHaveLength(0);
    expect(await asAnon('select * from transactions')).toHaveLength(0);
  });

  it('mengembalikan null jika katalog nonaktif atau slug tidak ditemukan', async () => {
    await as(
      OWNER_A,
      `update profiles set slug = 'toko-a', whatsapp = '628123456789', catalog_enabled = false where id = '${OWNER_A}'`
    );
    expect(await asAnon(`select get_public_catalog('toko-a') as data`)).toEqual([{ data: null }]);
    expect(await asAnon(`select get_public_catalog('tidak-ada') as data`)).toEqual([{ data: null }]);
  });

  it('hanya mengembalikan data publik yang aman dan menyembunyikan produk nonaktif/disembunyikan', async () => {
    await as(
      OWNER_A,
      `update profiles
       set slug = 'dapur-a',
           whatsapp = '628123456789',
           catalog_enabled = true,
           catalog_note = 'Buka 07.00',
           catalog_payment_methods = array['cash', 'qris', 'transfer'],
           catalog_qris_url = 'https://contoh/qris.png',
           catalog_transfer_info = 'BCA 1234567890 a.n. Toko A'
       where id = '${OWNER_A}'`
    );
    await as(
      OWNER_A,
      `insert into products (user_id, name, price, stock, is_active, show_in_catalog, description) values
        ('${OWNER_A}', 'Air Mineral', 4000, 0, true, true, 'Dingin'),
        ('${OWNER_A}', 'Rahasia', 9000, 10, true, false, null),
        ('${OWNER_A}', 'Nonaktif', 8000, 10, false, true, null)`
    );

    const [{ data }] = await asAnon<{
      data: {
        store: Record<string, unknown>;
        products: Array<Record<string, unknown>>;
      };
    }>(`select get_public_catalog('DAPUR-A') as data`);

    expect(data.store).toEqual({
      name: 'Toko A',
      address: null,
      slug: 'dapur-a',
      whatsapp: '628123456789',
      note: 'Buka 07.00',
      payment_methods: ['cash', 'qris', 'transfer'],
      qris_url: 'https://contoh/qris.png',
      transfer_info: 'BCA 1234567890 a.n. Toko A',
    });
    expect(data.store).not.toHaveProperty('id');

    // Urutan: stok ada (abjad: Kopi, Teh), lalu stok habis (Air Mineral)
    expect(data.products.map((p) => [p.name, p.stock_status])).toEqual([
      ['Kopi', 'available'],
      ['Teh', 'low'],
      ['Air Mineral', 'out'],
    ]);
    for (const p of data.products) {
      expect(p).not.toHaveProperty('user_id');
      expect(p).not.toHaveProperty('stock');
      expect(p).not.toHaveProperty('sku');
    }
  });

  it('menolak slug tidak valid, slug duplikat, dan metode pembayaran tidak dikenal', async () => {
    await expect(
      as(OWNER_A, `update profiles set slug = 'Toko A!' where id = '${OWNER_A}'`)
    ).rejects.toThrow();

    await expect(
      as(OWNER_A, `update profiles set catalog_payment_methods = array['crypto'] where id = '${OWNER_A}'`)
    ).rejects.toThrow();

    await as(OWNER_A, `update profiles set slug = 'toko-unik' where id = '${OWNER_A}'`);
    await expect(
      as(OWNER_B, `update profiles set slug = 'toko-unik' where id = '${OWNER_B}'`)
    ).rejects.toThrow(/unique|duplicate/);
  });
});

describe('pesanan online', () => {
  const OTHER = 'dddddddd-0000-4000-8000-000000000099';

  async function enableCatalog(methods = "array['cash', 'qris']"): Promise<void> {
    await as(
      OWNER_A,
      `update profiles set slug = 'toko-a', catalog_enabled = true, catalog_payment_methods = ${methods}
       where id = '${OWNER_A}'`
    );
  }

  async function submit(
    customer: Record<string, unknown> = {},
    items: unknown = [{ product_id: PRODUCT, qty: 2 }],
    slug = 'toko-a'
  ): Promise<{ id: string; total: number; items: Array<{ name: string; price: number; qty: number }> }> {
    const [{ data }] = await asAnon<{
      data: { id: string; total: number; items: Array<{ name: string; price: number; qty: number }> };
    }>(
      'select submit_online_order($1, $2::jsonb, $3::jsonb) as data',
      [slug, JSON.stringify({ name: 'Budi', phone: '0812-3456-789', payment_method: 'qris', ...customer }), JSON.stringify(items)]
    );
    return data;
  }

  it('anon bisa mengirim pesanan dengan harga dari database, tanpa memotong stok', async () => {
    await enableCatalog();
    const result = await submit({}, [
      { product_id: PRODUCT, qty: 1, price: 1 },
      { product_id: PRODUCT, qty: 1 },
      { product_id: PRODUCT_2, qty: 1 },
    ]);
    expect(result.total).toBe(13_000);
    expect(result.items).toEqual([
      expect.objectContaining({ name: 'Kopi', price: 5000, qty: 2 }),
      expect.objectContaining({ name: 'Teh', price: 3000, qty: 1 }),
    ]);

    const rows = await as<{ customer_phone: string; payment_method: string; status: string; items: unknown[] }>(
      OWNER_A,
      'select customer_phone, payment_method, status, items from online_orders'
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ customer_phone: '628123456789', payment_method: 'qris', status: 'new' });
    expect(rows[0].items).toHaveLength(2);
    expect(await stock()).toBe(10);
  });

  it('menolak katalog nonaktif, produk tersembunyi/milik toko lain, qty & data tidak valid', async () => {
    await expect(submit()).rejects.toThrow(/tidak ditemukan/);
    await enableCatalog();

    await db.exec(`
      insert into products (id, user_id, name, price, stock) values ('${OTHER}', '${OWNER_B}', 'Milik B', 1000, 5);
      update products set show_in_catalog = false where id = '${PRODUCT_2}';
    `);
    await expect(submit({}, [{ product_id: PRODUCT_2, qty: 1 }])).rejects.toThrow(/tidak tersedia/);
    await expect(submit({}, [{ product_id: OTHER, qty: 1 }])).rejects.toThrow(/tidak tersedia/);
    await expect(submit({}, [{ product_id: PRODUCT, qty: 0 }])).rejects.toThrow(/tidak valid/);
    await expect(submit({}, [{ product_id: PRODUCT, qty: 1.5 }])).rejects.toThrow(/tidak valid/);
    await expect(submit({}, [{ product_id: PRODUCT, qty: 11 }])).rejects.toThrow(/Stok Kopi/);
    await expect(submit({}, [])).rejects.toThrow(/1 sampai 30/);
    await expect(submit({ name: ' ' })).rejects.toThrow(/Nama/);
    await expect(submit({ phone: '123' })).rejects.toThrow(/WhatsApp/);
    await expect(submit({ payment_method: 'transfer' })).rejects.toThrow(/Metode pembayaran/);
  });

  it('membatasi 5 pesanan per nomor per jam', async () => {
    await enableCatalog();
    for (let i = 0; i < 5; i++) await submit({}, [{ product_id: PRODUCT, qty: 1 }]);
    await expect(submit({}, [{ product_id: PRODUCT, qty: 1 }])).rejects.toThrow(/Terlalu banyak/);
    await submit({ phone: '081299990000' }, [{ product_id: PRODUCT, qty: 1 }]);
  });

  it('anon tidak bisa membaca/menulis tabel, toko lain tidak bisa melihat, kasir bisa memproses', async () => {
    await enableCatalog();
    const { id } = await submit();

    await expect(asAnon('select * from online_orders')).rejects.toThrow(/permission denied/);
    await expect(
      asAnon(
        `insert into online_orders (store_id, customer_name, customer_phone, items, total_amount)
         values ('${OWNER_A}', 'x', '62812345678', '[]', 0)`
      )
    ).rejects.toThrow(/permission denied/);

    expect(await as(OWNER_B, 'select * from online_orders')).toHaveLength(0);
    expect(await as(OWNER_B, `update online_orders set status = 'cancelled' returning id`)).toHaveLength(0);

    await joinAsCashier();
    const ready = await as<{ status: string }>(
      CASHIER,
      `update online_orders set status = 'ready' where id = $1 returning status`,
      [id]
    );
    expect(ready).toEqual([{ status: 'ready' }]);

    const updated = await as<{ status: string; transaction_id: string; delivery_proof_url: string }>(
      CASHIER,
      `update online_orders
       set status = 'done',
           transaction_id = '${TX}',
           delivery_proof_url = 'https://contoh.supabase.co/storage/v1/object/public/product-images/a/delivery/1.webp'
       where id = $1
       returning status, transaction_id, delivery_proof_url`,
      [id]
    );
    expect(updated).toEqual([
      {
        status: 'done',
        transaction_id: TX,
        delivery_proof_url: 'https://contoh.supabase.co/storage/v1/object/public/product-images/a/delivery/1.webp',
      },
    ]);
    await expect(
      as(CASHIER, `update online_orders set delivery_proof_url = 'javascript:alert(1)' where id = $1`, [id])
    ).rejects.toThrow();
    await expect(
      as(CASHIER, `update online_orders set status = 'new' where id = $1`, [id])
    ).rejects.toThrow(/tidak bisa diubah statusnya/);
    await expect(as(CASHIER, `update online_orders set total_amount = 1 where id = $1`, [id])).rejects.toThrow(
      /permission denied/
    );
  });

  it('menolak URL non-https pada QRIS/foto produk dan metode pembayaran kosong', async () => {
    await expect(
      as(OWNER_A, `update profiles set catalog_qris_url = 'javascript:alert(1)' where id = '${OWNER_A}'`)
    ).rejects.toThrow();
    await expect(
      as(OWNER_A, `update products set image_url = 'http://tidak-aman.test/a.jpg' where id = '${PRODUCT}'`)
    ).rejects.toThrow();
    await expect(
      as(OWNER_A, `update profiles set catalog_payment_methods = array[]::text[] where id = '${OWNER_A}'`)
    ).rejects.toThrow();
  });
});
