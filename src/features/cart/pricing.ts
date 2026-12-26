export interface PricedItem {
  price: number;
  qty: number;
}

export interface PricingInput {
  items: readonly PricedItem[];
  discount: number;
  taxRatePercent: number;
  shipping: number;
  extraFee?: number;
}

export interface Totals {
  subtotal: number;
  taxable: number;
  tax: number;
  total: number;
}

export function sumSubtotal(items: readonly PricedItem[]): number {
  return items.reduce((sum, item) => sum + item.price * item.qty, 0);
}

export function sumQty(items: readonly Pick<PricedItem, 'qty'>[]): number {
  return items.reduce((sum, item) => sum + item.qty, 0);
}

// Semua nilai rupiah bulat. Ongkir & biaya tambahan ditambahkan setelah pajak.
export function calculateTotals({ items, discount, taxRatePercent, shipping, extraFee = 0 }: PricingInput): Totals {
  const subtotal = sumSubtotal(items);
  const taxable = Math.max(0, subtotal - discount);
  const tax = Math.round(taxable * (taxRatePercent / 100));
  return { subtotal, taxable, tax, total: taxable + tax + extraFee + shipping };
}

// Pajak tidak disimpan per transaksi, jadi diturunkan balik dari total yang tersimpan.
export function deriveTax(transaction: {
  items: readonly PricedItem[];
  total_amount: number;
  discount_amount: number;
  shipping_amount: number;
  extra_fee_amount?: number;
}): number {
  const taxable = Math.max(0, sumSubtotal(transaction.items) - transaction.discount_amount);
  return transaction.total_amount - taxable - transaction.shipping_amount - (transaction.extra_fee_amount ?? 0);
}

const NOTE_STEPS = [5_000, 10_000, 20_000, 50_000, 100_000];

// Nominal yang lazim diserahkan pembeli: total dibulatkan ke atas ke kelipatan uang kertas.
export function suggestCashAmounts(total: number): number[] {
  const amounts = NOTE_STEPS.map((step) => Math.ceil(total / step) * step).filter((amount) => amount > total);
  return [...new Set(amounts)].sort((a, b) => a - b).slice(0, 3);
}
