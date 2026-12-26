import { describe, expect, it } from 'vitest';
import { calculateTotals, deriveTax, suggestCashAmounts, sumQty } from './pricing';

const items = [
  { price: 15_000, qty: 2 },
  { price: 3_500, qty: 1 },
];

describe('calculateTotals', () => {
  it('menjumlahkan item tanpa potongan', () => {
    expect(calculateTotals({ items, discount: 0, taxRatePercent: 0, shipping: 0 })).toEqual({
      subtotal: 33_500,
      taxable: 33_500,
      tax: 0,
      total: 33_500,
    });
  });

  it('mengenakan pajak setelah diskon, dan tidak pada ongkir', () => {
    expect(calculateTotals({ items, discount: 3_500, taxRatePercent: 11, shipping: 10_000 })).toEqual({
      subtotal: 33_500,
      taxable: 30_000,
      tax: 3_300,
      total: 43_300,
    });
  });

  it('membulatkan pajak ke rupiah utuh', () => {
    const { tax } = calculateTotals({
      items: [{ price: 999, qty: 1 }],
      discount: 0,
      taxRatePercent: 11,
      shipping: 0,
    });
    expect(tax).toBe(110);
  });

  it('tidak menghasilkan total negatif saat diskon melebihi subtotal', () => {
    expect(calculateTotals({ items, discount: 50_000, taxRatePercent: 11, shipping: 5_000 }).total).toBe(5_000);
  });
  it('menambahkan biaya tambahan (extraFee) ke total tanpa mengubah nilai pajak', () => {
    expect(calculateTotals({ items, discount: 0, taxRatePercent: 0, shipping: 0, extraFee: 2_000 })).toEqual({
      subtotal: 33_500,
      taxable: 33_500,
      tax: 0,
      total: 35_500,
    });
  });
});

describe('deriveTax', () => {
  it.each([
    { discount: 0, taxRatePercent: 11, shipping: 0, extraFee: 0 },
    { discount: 3_500, taxRatePercent: 11, shipping: 10_000, extraFee: 2_000 },
    { discount: 50_000, taxRatePercent: 11, shipping: 5_000, extraFee: 1_000 },
  ])('mengembalikan pajak yang sama dengan saat checkout: %o', (input) => {
    const totals = calculateTotals({ items, ...input });
    expect(
      deriveTax({
        items,
        total_amount: totals.total,
        discount_amount: input.discount,
        shipping_amount: input.shipping,
        extra_fee_amount: input.extraFee,
      })
    ).toBe(totals.tax);
  });
});

it('sumQty menjumlahkan kuantitas', () => {
  expect(sumQty(items)).toBe(3);
});

it.each([
  [19_800, [20_000, 50_000, 100_000]],
  [20_000, [50_000, 100_000]],
  [100_000, []],
  [101_000, [105_000, 110_000, 120_000]],
  [0, []],
])('suggestCashAmounts(%i)', (total, expected) => {
  expect(suggestCashAmounts(total)).toEqual(expected);
});
