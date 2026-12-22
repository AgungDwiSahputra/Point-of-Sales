import { expect, it, vi } from 'vitest';
import type { LocalProduct, LocalTransaction } from '@/lib/db';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
const { subtractUnsynced } = await import('./productCache');

const product = (id: string, stock: number) => ({ id, stock }) as LocalProduct;
const sale = (qty: number, synced: string[] = []) =>
  ({ items: [{ product_id: 'a', name: 'A', price: 1, qty }], synced_item_ids: synced }) as unknown as LocalTransaction;

it('mengurangi stok server dengan penjualan yang belum terkirim', () => {
  expect(subtractUnsynced([product('a', 10), product('b', 4)], [sale(2), sale(3)]).map((p) => p.stock)).toEqual([5, 4]);
});

it('tidak menghitung ulang yang sudah dipotong di server, dan tidak pernah negatif', () => {
  expect(subtractUnsynced([product('a', 10)], [sale(2, ['a'])])[0].stock).toBe(10);
  expect(subtractUnsynced([product('a', 1)], [sale(5)])[0].stock).toBe(0);
});
