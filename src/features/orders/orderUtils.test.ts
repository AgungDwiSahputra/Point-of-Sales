import { describe, expect, it } from 'vitest';
import type { LocalProduct } from '@/lib/db';
import {
  buildSellerWhatsappMessage,
  mapOrderPaymentMethod,
  mapOrderToCartItems,
  type OnlineOrder,
} from './orderUtils';

const localProducts: LocalProduct[] = [
  { id: 'p1', user_id: 'u1', name: 'Kopi Susu', price: 15000, stock: 5, is_active: true, updated_at: '' },
  { id: 'p2', user_id: 'u1', name: 'Roti Bakar', price: 12000, stock: 2, is_active: true, updated_at: '' },
  { id: 'p3', user_id: 'u1', name: 'Es Teh', price: 5000, stock: 0, is_active: true, updated_at: '' },
  { id: 'p4', user_id: 'u1', name: 'Nonaktif', price: 9000, stock: 10, is_active: false, updated_at: '' },
];

describe('ordersApi helpers', () => {
  it('memetakan item pesanan ke keranjang sesuai stok lokal dan mencatat peringatan', () => {
    const { cartItems, warnings } = mapOrderToCartItems(
      [
        { product_id: 'p1', name: 'Kopi Lama', price: 10000, qty: 2 },
        { product_id: 'p2', name: 'Roti Bakar', price: 12000, qty: 4 },
        { product_id: 'p3', name: 'Es Teh', price: 5000, qty: 1 },
        { product_id: 'p4', name: 'Nonaktif', price: 9000, qty: 1 },
        { product_id: 'missing', name: 'Produk Hilang', price: 7000, qty: 1 },
      ],
      localProducts
    );

    expect(cartItems).toEqual([
      { product_id: 'p1', name: 'Kopi Susu', price: 15000, stock: 5, qty: 2 },
      { product_id: 'p2', name: 'Roti Bakar', price: 12000, stock: 2, qty: 2 },
    ]);
    expect(warnings).toHaveLength(4);
    expect(warnings[0]).toContain('Roti Bakar');
    expect(warnings[1]).toContain('Es Teh');
    expect(warnings[2]).toContain('Nonaktif');
    expect(warnings[3]).toContain('Produk Hilang');
  });

  it('memetakan metode pembayaran katalog ke metode kasir', () => {
    expect(mapOrderPaymentMethod('qris')).toBe('qris');
    expect(mapOrderPaymentMethod('cash')).toBe('cash');
    expect(mapOrderPaymentMethod('transfer')).toBe('cash');
  });

  it('menyusun pesan WA penjual untuk menghubungi pembeli', () => {
    const order: OnlineOrder = {
      id: 'ab12cd34-0000-4000-8000-000000000001',
      store_id: 'u1',
      customer_name: 'Ibu Rina',
      customer_phone: '628123456789',
      customer_address: 'Blok C2 No. 15',
      note: 'tanpa es',
      payment_method: 'qris',
      items: [{ product_id: 'p1', name: 'Kopi Susu', price: 15000, qty: 2 }],
      total_amount: 30000,
      status: 'new',
      transaction_id: null,
      created_at: '2026-12-22T10:00:00Z',
      updated_at: '2026-12-22T10:00:00Z',
    };

    const msg = buildSellerWhatsappMessage('Dapur Bunda', order);
    expect(msg).toContain('Ibu Rina');
    expect(msg).toContain('*Dapur Bunda*');
    expect(msg).toContain('*#AB12CD*');
    expect(msg).toContain('30.000');
    expect(msg).toContain('QRIS');
    expect(msg).toContain('2x Kopi Susu');
    expect(msg).toContain('Blok C2 No. 15');
  });
});
