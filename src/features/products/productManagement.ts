import { db, type LocalProduct } from '@/lib/db';
import { describeError, type ActionResult } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export interface ProductInput {
  name: string;
  price: number;
  sku: string;
  stock: number;
  description?: string;
  image_url?: string | null;
  show_in_catalog?: boolean;
}

interface ProductRow extends Omit<LocalProduct, 'price' | 'sku' | 'image_url' | 'description' | 'show_in_catalog'> {
  price: number | string;
  sku: string | null;
  image_url: string | null;
  description: string | null;
  show_in_catalog: boolean | null;
}

function toLocalProduct(row: ProductRow): LocalProduct {
  return {
    ...row,
    sku: row.sku ?? undefined,
    image_url: row.image_url ?? undefined,
    description: row.description ?? undefined,
    show_in_catalog: row.show_in_catalog ?? true,
    price: Math.round(Number(row.price)),
  };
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
      .insert({
        name: input.name,
        price: input.price,
        stock: input.stock,
        user_id: userId,
        sku: input.sku || null,
        description: input.description?.trim() || null,
        image_url: input.image_url || null,
        show_in_catalog: input.show_in_catalog ?? true,
      })
      .select()
      .single()
  );
}

// Stok hanya dikirim kalau memang diubah: mengirim angka lama akan menghapus penjualan yang terjadi
// di perangkat lain selama formulir terbuka.
export function updateProduct(product: LocalProduct, input: ProductInput): Promise<ActionResult> {
  const patch = {
    name: input.name,
    price: input.price,
    sku: input.sku || null,
    description: input.description?.trim() || null,
    image_url: input.image_url ?? null,
    show_in_catalog: input.show_in_catalog ?? true,
    ...(input.stock !== product.stock && { stock: input.stock }),
  };
  return saveRow(supabase.from('products').update(patch).eq('id', product.id).select().single());
}

// Dinonaktifkan, bukan dihapus: produk yang pernah terjual masih dirujuk riwayat transaksi.
export function setProductActive(productId: string, isActive: boolean): Promise<ActionResult> {
  return saveRow(supabase.from('products').update({ is_active: isActive }).eq('id', productId).select().single());
}
