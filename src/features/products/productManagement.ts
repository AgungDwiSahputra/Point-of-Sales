import { db, type LocalProduct } from '@/lib/db';
import { describeError, type ActionResult } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export interface ProductInput {
  name: string;
  price: number;
  sku: string;
  stock: number;
}

interface ProductRow extends Omit<LocalProduct, 'price' | 'sku'> {
  price: number | string;
  sku: string | null;
}

function toLocalProduct(row: ProductRow): LocalProduct {
  return { ...row, sku: row.sku ?? undefined, price: Math.round(Number(row.price)) };
}

// Hanya baris yang berubah yang disimpan ke cache lokal, dari respons yang sama - tanpa memuat ulang katalog.
async function saveRow(response: PromiseLike<{ data: ProductRow | null; error: { message: string; code?: string } | null }>) {
  const { data, error } = await response;
  if (error?.code === '23505') return { ok: false, error: 'SKU ini sudah dipakai produk lain.' };
  if (error || !data) return { ok: false, error: describeError(error, 'Gagal menyimpan produk') };

  await db.products.put(toLocalProduct(data));
  return { ok: true };
}

export function createProduct(userId: string, input: ProductInput): Promise<ActionResult> {
  return saveRow(
    supabase
      .from('products')
      .insert({ ...input, user_id: userId, sku: input.sku || null })
      .select()
      .single()
  );
}

// Stok hanya dikirim kalau memang diubah: mengirim angka lama akan menghapus penjualan yang terjadi
// di perangkat lain selama formulir terbuka.
export function updateProduct(product: LocalProduct, input: ProductInput): Promise<ActionResult> {
  const { stock, ...rest } = input;
  const patch = { ...rest, sku: input.sku || null, ...(stock !== product.stock && { stock }) };
  return saveRow(supabase.from('products').update(patch).eq('id', product.id).select().single());
}

// Dinonaktifkan, bukan dihapus: produk yang pernah terjual masih dirujuk riwayat transaksi.
export function setProductActive(productId: string, isActive: boolean): Promise<ActionResult> {
  return saveRow(supabase.from('products').update({ is_active: isActive }).eq('id', productId).select().single());
}
