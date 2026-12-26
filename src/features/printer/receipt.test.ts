import type { ConnectedBluetoothPrinter } from '@point-of-sale/webbluetooth-receipt-printer';
import { expect, it } from 'vitest';
import { buildReceipt, type PrintableTransaction, type StoreInfo } from './receipt';

const device: ConnectedBluetoothPrinter = {
  type: 'bluetooth',
  name: 'Printer Uji',
  id: 'uji',
  language: 'esc-pos',
  codepageMapping: 'epson',
};

const transaction: PrintableTransaction = {
  id: 'a1b2c3d4-0000-4000-8000-000000000000',
  items: [
    { product_id: '1', name: 'Es Teh', price: 5_000, qty: 1 },
    { product_id: '2', name: 'Ayam Katsu Saos HOT PEDAS', price: 20_000, qty: 1 },
  ],
  discount_amount: 5_000,
  shipping_amount: 8_000,
  payment_method: 'cash',
  cash_received: 50_000,
  total_amount: 30_200, // (25.000 - 5.000) + pajak 11% + ongkir 8.000
  client_created_at: '2026-07-12T05:00:00.000Z',
};

function printedText(store: StoreInfo = { name: 'Toko Uji', address: 'Jl. Merdeka 10' }): string {
  return new TextDecoder('latin1').decode(buildReceipt(transaction, store, device));
}

it('mencantumkan identitas toko, item, dan rincian biaya', () => {
  const text = printedText();
  for (const expected of [
    'TOKO UJI',
    'Jl. Merdeka 10',
    'ID Transaksi: a1b2c3d4',
    'Tanggal: 12 Juli 2026',
    'Es Teh       | 1 x 5.000 = 5.000',
    'Diskon      : (5.000)',
    'Pajak       : 2.200',
    'Ongkir      : 8.000',
    'GRAND TOTAL : Rp30.200',
    'Tunai       : 50.000',
    'Kembali     : 19.800',
  ]) {
    expect(text).toContain(expected);
  }
});

it('memindahkan rincian ke baris kedua saat nama produk terlalu panjang untuk kertas 58mm', () => {
  expect(printedText()).toMatch(/Ayam Katsu Saos HOT PEDAS\s+\| 1 x 20\.000 = 20\.000/);
});

it('tidak mencetak baris alamat untuk toko yang belum mengisinya', () => {
  expect(printedText({ name: 'Toko Uji', address: null })).toMatch(/TOKO UJI[^-]*-{32}/);
});

it('mencetak baris Tambahan beserta keterangannya jika ada biaya tambahan', () => {
  const withExtra: PrintableTransaction = {
    ...transaction,
    discount_amount: 0,
    shipping_amount: 0,
    extra_fee_amount: 2_000,
    extra_fee_note: 'Level 5-6 (2 porsi)',
    total_amount: 27_000,
  };
  const text = new TextDecoder('latin1').decode(buildReceipt(withExtra, { name: 'Toko Uji' }, device));
  expect(text).toContain('Tambahan    : 2.000');
  expect(text).toContain('(Level 5-6 (2 porsi))');
  expect(text).toContain('GRAND TOTAL : Rp27.000');
});
