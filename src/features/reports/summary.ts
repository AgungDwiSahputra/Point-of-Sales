import { sumQty } from '@/features/cart/pricing';
import type { PaymentMethod } from '@/lib/db';
import { toDateString, type DateRange } from './dateRange';
import type { ReportTransaction } from './reports';

export interface ProductSales {
  name: string;
  qty: number;
  revenue: number;
}

export interface Summary {
  total: number;
  count: number;
  itemCount: number;
  average: number;
  voidedCount: number;
  byMethod: Record<PaymentMethod, number>;
  topProducts: ProductSales[];
}

const TOP_PRODUCT_COUNT = 5;

export function summarize(transactions: readonly ReportTransaction[]): Summary {
  const active = transactions.filter((tx) => !tx.voided_at);
  const byMethod: Record<PaymentMethod, number> = { cash: 0, qris: 0 };
  const products = new Map<string, ProductSales>();

  for (const tx of active) {
    byMethod[tx.payment_method] += tx.total_amount;
    for (const item of tx.items) {
      const entry = products.get(item.product_id) ?? { name: item.name, qty: 0, revenue: 0 };
      entry.qty += item.qty;
      entry.revenue += item.price * item.qty;
      products.set(item.product_id, entry);
    }
  }

  const total = byMethod.cash + byMethod.qris;
  return {
    total,
    count: active.length,
    itemCount: active.reduce((sum, tx) => sum + sumQty(tx.items), 0),
    average: active.length ? Math.round(total / active.length) : 0,
    voidedCount: transactions.length - active.length,
    byMethod,
    topProducts: [...products.values()]
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, TOP_PRODUCT_COUNT),
  };
}

export interface SalesBucket {
  label: string; // singkat, untuk sumbu
  title: string; // lengkap, untuk keterangan dan tabel
  total: number;
  count: number;
}

const OPENING_HOUR = 8;
const CLOSING_HOUR = 20;
const MAX_DAILY_BUCKETS = 62;

// Satu hari dipecah per jam, sampai dua bulan per hari, selebihnya per bulan.
export function bucketSales(transactions: readonly ReportTransaction[], range: DateRange): SalesBucket[] {
  const active = transactions.filter((tx) => !tx.voided_at);
  const buckets = new Map<string, SalesBucket>();
  let keyOf: (date: Date) => string;

  const [year, month, day] = range.from.split('-').map(Number);
  const lastDay = new Date(`${range.to}T00:00:00`);
  const dayCount = Math.round((lastDay.getTime() - new Date(year, month - 1, day).getTime()) / 86_400_000) + 1;

  if (dayCount <= 1) {
    const hours = active.map((tx) => new Date(tx.client_created_at).getHours());
    keyOf = (date) => String(date.getHours());
    for (let h = Math.min(OPENING_HOUR, ...hours); h <= Math.max(CLOSING_HOUR, ...hours); h++) {
      const label = String(h).padStart(2, '0');
      buckets.set(String(h), { label, title: `${label}.00–${label}.59`, total: 0, count: 0 });
    }
  } else if (dayCount <= MAX_DAILY_BUCKETS) {
    keyOf = toDateString;
    for (let i = 0; i < dayCount; i++) {
      const date = new Date(year, month - 1, day + i);
      buckets.set(toDateString(date), {
        label: date.toLocaleDateString('id-ID', dayCount <= 7 ? { weekday: 'short' } : { day: 'numeric' }),
        title: date.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' }),
        total: 0,
        count: 0,
      });
    }
  } else {
    keyOf = (date) => toDateString(date).slice(0, 7);
    for (let date = new Date(year, month - 1, 1); date <= lastDay; date.setMonth(date.getMonth() + 1)) {
      buckets.set(keyOf(date), {
        label: date.toLocaleDateString('id-ID', { month: 'short' }),
        title: date.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }),
        total: 0,
        count: 0,
      });
    }
  }

  for (const tx of active) {
    const bucket = buckets.get(keyOf(new Date(tx.client_created_at)));
    if (!bucket) continue;
    bucket.total += tx.total_amount;
    bucket.count += 1;
  }
  return [...buckets.values()];
}
