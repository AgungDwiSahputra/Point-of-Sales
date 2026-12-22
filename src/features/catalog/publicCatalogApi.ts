import { supabase } from '@/lib/supabase';

export type StockStatus = 'available' | 'low' | 'out';

export interface PublicStore {
  name: string;
  address: string | null;
  slug: string;
  whatsapp: string | null;
  note: string | null;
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

  const raw = data as { store?: PublicStore; products?: PublicProduct[] };
  if (!raw.store) return null;

  return {
    store: raw.store,
    products: Array.isArray(raw.products)
      ? raw.products.map((p) => ({ ...p, price: Math.round(Number(p.price)) }))
      : [],
  };
}
