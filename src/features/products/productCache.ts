import { db, type LocalProduct, type LocalTransaction } from '@/lib/db';
import { describeError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { syncPendingTransactions } from '@/lib/sync';

// Kurangi stok server dengan penjualan yang belum sampai ke server, supaya stok di layar tidak
// melompat naik kembali setelah katalog dimuat ulang.
export function subtractUnsynced(products: LocalProduct[], unsynced: LocalTransaction[]): LocalProduct[] {
  const sold = new Map<string, number>();
  for (const tx of unsynced) {
    for (const item of tx.items) {
      if (tx.synced_item_ids?.includes(item.product_id)) continue;
      sold.set(item.product_id, (sold.get(item.product_id) ?? 0) + item.qty);
    }
  }
  return products.map((p) => ({ ...p, stock: Math.max(0, p.stock - (sold.get(p.id) ?? 0)) }));
}

// Mengirim transaksi tertunda lebih dulu, baru mengambil katalog, supaya stok server sudah terkini.
export async function refreshCatalog(storeId: string): Promise<string | null> {
  if (!navigator.onLine) return null; // cache lokal tetap dipakai
  await syncPendingTransactions();

  const { data, error } = await supabase
    .from('products')
    .select('id, user_id, name, price, sku, stock, is_active, image_url, description, show_in_catalog, updated_at')
    .eq('user_id', storeId);
  if (error) return describeError(error);

  // Postgres numeric bisa datang sebagai string lewat PostgREST - paksa ke rupiah bulat.
  const products: LocalProduct[] = data.map((p) => ({
    ...p,
    sku: p.sku ?? undefined,
    image_url: p.image_url ?? undefined,
    description: p.description ?? undefined,
    show_in_catalog: p.show_in_catalog ?? true,
    price: Math.round(Number(p.price)),
  }));

  await db.transaction('rw', db.products, db.transactions, async () => {
    const unsynced = await db.transactions
      .where('sync_status')
      .anyOf('pending', 'sync_error')
      .and((tx) => tx.user_id === storeId)
      .toArray();
    await db.products.where('user_id').equals(storeId).delete();
    await db.products.bulkAdd(subtractUnsynced(products, unsynced));
  });
  return null;
}
