import { db, type LocalProduct } from '@/lib/db';
import { useLiveQuery } from '@/lib/useLiveQuery';

export function useProducts(storeId: string): LocalProduct[] {
  return useLiveQuery(() => db.products.where('user_id').equals(storeId).sortBy('name'), [storeId], []);
}
