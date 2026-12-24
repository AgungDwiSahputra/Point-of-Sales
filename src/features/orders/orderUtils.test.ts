import { describe, expect, it } from 'vitest';
import type { LocalProduct } from '@/lib/db';
import {
  buildSellerWhatsappMessage,
  formatCustomerGreeting,
  mapOrderPaymentMethod,
  mapOrderToCartItems,
  nextStatusAfterCheckout,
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

  it('menentukan status setelah checkout kasir (masuk Diproses atau tetap Siap Diantar)', () => {
    expect(nextStatusAfterCheckout('new')).toBe('processing');
    expect(nextStatusAfterCheckout('processing')).toBe('processing');
    expect(nextStatusAfterCheckout('ready')).toBe('ready');
    expect(nextStatusAfterCheckout('done')).toBe('done');
  });

  it('menghindari sapaan Kak ganda jika nama sudah memiliki sebutan', () => {
    expect(formatCustomerGreeting('Ibu Salma')).toBe('Ibu Salma');
    expect(formatCustomerGreeting('Bu Rina')).toBe('Bu Rina');
    expect(formatCustomerGreeting('Bapak Hendra')).toBe('Bapak Hendra');
    expect(formatCustomerGreeting('Pak Budi')).toBe('Pak Budi');
    expect(formatCustomerGreeting('BPK. Andi')).toBe('BPK. Andi');
    expect(formatCustomerGreeting('Kak Ani')).toBe('Kak Ani');
    expect(formatCustomerGreeting('Mas Eko')).toBe('Mas Eko');
    expect(formatCustomerGreeting('Mba Sari')).toBe('Mba Sari');
    expect(formatCustomerGreeting('Salma')).toBe('Kak Salma');
    expect(formatCustomerGreeting('  Budi  Santoso ')).toBe('Kak Budi Santoso');
    expect(formatCustomerGreeting('')).toBe('Kak');
  });

  it('menyusun pesan WA penjual untuk konfirmasi, chat netral, siap diantar, dan selesai', () => {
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
      delivery_proof_url: null,
      created_at: '2026-12-22T10:00:00Z',
      updated_at: '2026-12-22T10:00:00Z',
    };

    const accepted = buildSellerWhatsappMessage('Dapur Bunda', order, 'accepted');
    expect(accepted).toContain('Halo Ibu Rina,');
    expect(accepted).not.toContain('Kak Ibu');
    expect(accepted).toContain('*Dapur Bunda*');
    expect(accepted).toContain('*#AB12CD*');
    expect(accepted).toContain('30.000');
    expect(accepted).toContain('QRIS');
    expect(accepted).toContain('2x Kopi Susu');
    expect(accepted).toContain('Blok C2 No. 15');

    const chat = buildSellerWhatsappMessage('Dapur Bunda', { ...order, customer_name: 'Salma' }, 'chat');
    expect(chat).toBe('Halo Kak Salma, kami dari *Dapur Bunda* terkait pesanan *#AB12CD*.');

    const ready = buildSellerWhatsappMessage('Dapur Bunda', order, 'ready');
    expect(ready).toContain('Halo Ibu Rina,');
    expect(ready).toContain('*#AB12CD*');
    expect(ready).toContain('siap dan sedang menuju alamat Anda');

    const done = buildSellerWhatsappMessage('Dapur Bunda', order, 'done');
    expect(done).toContain('Halo Ibu Rina,');
    expect(done).toContain('*#AB12CD*');
    expect(done).toContain('selesai diantar');
    expect(done).not.toContain('Bukti antar:');

    const doneWithProof = buildSellerWhatsappMessage(
      'Dapur Bunda',
      { ...order, delivery_proof_url: 'https://contoh.supabase.co/storage/v1/object/public/product-images/u1/delivery/1.webp' },
      'done'
    );
    expect(doneWithProof).toContain(
      'Bukti antar: https://contoh.supabase.co/storage/v1/object/public/product-images/u1/delivery/1.webp'
    );
  });
});
