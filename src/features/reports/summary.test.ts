import { describe, expect, it } from 'vitest';
import { toCsv } from './csv';
import type { ReportTransaction } from './reports';
import { bucketSales, summarize } from './summary';

const tx = (overrides: Partial<ReportTransaction> = {}): ReportTransaction => ({
  id: 'tx-1',
  total_amount: 10_000,
  discount_amount: 0,
  shipping_amount: 0,
  extra_fee_amount: 0,
  extra_fee_note: null,
  payment_method: 'cash',
  cash_received: null,
  cashier_name: null,
  sync_status: 'synced',
  client_created_at: '2026-07-15T03:00:00.000Z', // 10.00 WIB
  items: [{ product_id: 'a', name: 'Kopi', price: 5_000, qty: 2 }],
  voided_at: null,
  ...overrides,
});

describe('summarize', () => {
  it('mengabaikan transaksi yang dibatalkan dan memisahkan metode bayar', () => {
    const summary = summarize([
      tx(),
      tx({ payment_method: 'qris', total_amount: 3_000, items: [{ product_id: 'b', name: 'Teh', price: 3_000, qty: 1 }] }),
      tx({ voided_at: '2026-07-15T04:00:00Z', total_amount: 99_000 }),
    ]);
    expect(summary).toMatchObject({
      total: 13_000,
      count: 2,
      itemCount: 3,
      average: 6_500,
      voidedCount: 1,
      byMethod: { cash: 10_000, qris: 3_000 },
    });
    expect(summary.topProducts.map((p) => p.name)).toEqual(['Kopi', 'Teh']);
  });

  it('aman untuk rentang tanpa transaksi', () => {
    expect(summarize([])).toMatchObject({ total: 0, average: 0, topProducts: [] });
  });
});

describe('bucketSales', () => {
  const totalOf = (buckets: { total: number }[]) => buckets.reduce((sum, b) => sum + b.total, 0);

  it('satu hari dipecah per jam dan melebar mengikuti jam transaksi', () => {
    const buckets = bucketSales([tx(), tx({ client_created_at: '2026-07-15T15:30:00.000Z' })], {
      from: '2026-07-15',
      to: '2026-07-15',
    });
    expect([buckets[0].label, buckets.at(-1)?.label]).toEqual(['08', '22']);
    expect(buckets.find((b) => b.label === '10')).toMatchObject({ total: 10_000, count: 1 });
    expect(totalOf(buckets)).toBe(20_000);
  });

  it('beberapa hari dipecah per hari termasuk hari tanpa penjualan', () => {
    const buckets = bucketSales([tx()], { from: '2026-07-13', to: '2026-07-19' });
    expect(buckets.map((b) => b.total)).toEqual([0, 0, 10_000, 0, 0, 0, 0]);
  });

  it('rentang panjang dipecah per bulan', () => {
    const buckets = bucketSales([tx()], { from: '2026-05-20', to: '2026-08-03' });
    expect(buckets.map((b) => b.total)).toEqual([0, 0, 10_000, 0]);
  });
});

describe('toCsv', () => {
  const [header, row] = toCsv([
    tx({
      total_amount: 13_100,
      shipping_amount: 1_000,
      extra_fee_amount: 1_000,
      extra_fee_note: 'Level 5-6',
      cash_received: 20_000,
      items: [{ product_id: 'a', name: '=HYPERLINK("x");Kopi', price: 5_000, qty: 2 }],
    }),
  ]).split('\r\n');

  it('memakai BOM dan pemisah titik koma', () => {
    expect(header.startsWith('\uFEFFID Transaksi;Tanggal;Jam')).toBe(true);
  });

  it('menetralkan rumus, meng-escape kutip, dan menghitung pajak', () => {
    expect(row).toBe(
      `tx-1;2026-07-15;10:00;Pemilik;"'=HYPERLINK(""x"");Kopi x2";10000;0;1100;1000;Level 5-6;1000;13100;Cash;20000;Selesai`
    );
  });
});
