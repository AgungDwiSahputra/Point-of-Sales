import { sanitizePaymentMethods, type CatalogPaymentMethod } from './catalogUtils';
import { supabase } from '@/lib/supabase';

export type StockStatus = 'available' | 'low' | 'out';

export interface PublicStore {
  name: string;
  address: string | null;
  slug: string;
  whatsapp: string | null;
  note: string | null;
  payment_methods: CatalogPaymentMethod[];
  qris_url: string | null;
  transfer_info: string | null;
}

export interface PublicProduct {
  id: string;
  name: string;
  price: number;
  image_url: string | null;
  description: string | null;
  stock_status: StockStatus;
}

export interface PublicCatalog {
  store: PublicStore;
  products: PublicProduct[];
}

export async function fetchPublicCatalog(slug: string): Promise<PublicCatalog | null> {
  const { data, error } = await supabase.rpc('get_public_catalog', { p_slug: slug });
  if (error) throw error;
  if (!data || typeof data !== 'object') return null;

  const raw = data as {
    store?: Omit<PublicStore, 'payment_methods'> & { payment_methods?: unknown };
    products?: PublicProduct[];
  };
  if (!raw.store) return null;

  return {
    store: {
      name: raw.store.name,
      address: raw.store.address ?? null,
      slug: raw.store.slug,
      whatsapp: raw.store.whatsapp ?? null,
      note: raw.store.note ?? null,
      payment_methods: sanitizePaymentMethods(raw.store.payment_methods),
      qris_url: raw.store.qris_url ?? null,
      transfer_info: raw.store.transfer_info ?? null,
    },
    products: Array.isArray(raw.products)
      ? raw.products.map((p) => ({ ...p, price: Math.round(Number(p.price)) }))
      : [],
  };
}

export interface OnlineOrderInput {
  name: string;
  phone: string;
  address?: string;
  note?: string;
  payment_method?: CatalogPaymentMethod;
}

export interface SubmittedOrder {
  id: string;
  total: number;
}

// Harga & total dihitung ulang oleh server; klien hanya mengirim id produk dan jumlah.
export async function submitOnlineOrder(
  slug: string,
  customer: OnlineOrderInput,
  items: ReadonlyArray<{ product_id: string; qty: number }>
): Promise<SubmittedOrder> {
  const { data, error } = await supabase.rpc('submit_online_order', {
    p_slug: slug,
    p_customer: customer,
    p_items: items,
  });
  if (error) throw error;
  const result = data as { id?: string; total?: number } | null;
  if (!result?.id) throw new Error('Pesanan gagal dikirim. Coba lagi.');
  return { id: result.id, total: Number(result.total ?? 0) };
}
