import type { PaymentMethod } from '@/lib/db';
import { formatRupiah } from '@/lib/format';
import type { ProductSales } from './summary';

const METHODS: readonly { key: PaymentMethod; label: string; color: string }[] = [
  { key: 'cash', label: 'Cash', color: 'bg-accent' },
  { key: 'qris', label: 'QRIS', color: 'bg-tag-blue-fg' },
];

export function PaymentBreakdown({ byMethod }: { byMethod: Record<PaymentMethod, number> }) {
  const total = byMethod.cash + byMethod.qris;

  return (
    <div class="flex flex-col gap-4">
      <h2 class="text-base font-semibold">Metode bayar</h2>
      <div aria-hidden="true" class="flex h-3 gap-0.5 overflow-hidden rounded-full">
        {METHODS.filter((m) => byMethod[m.key] > 0).map((m) => (
          <span key={m.key} class={m.color} style={{ flexGrow: byMethod[m.key] }} />
        ))}
      </div>
      <ul class="flex flex-col gap-2 text-sm">
        {METHODS.map((m) => (
          <li key={m.key} class="flex items-center gap-2">
            <span class={`size-2.5 rounded-full ${m.color}`} />
            <span>{m.label}</span>
            <span class="text-ink-muted">{Math.round((byMethod[m.key] / total) * 100)}%</span>
            <span class="ml-auto font-semibold tabular-nums">{formatRupiah(byMethod[m.key])}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TopProducts({ products }: { products: ProductSales[] }) {
  const max = products[0]?.qty ?? 1;

  return (
    <div class="flex flex-col gap-4">
      <h2 class="text-base font-semibold">Produk terlaris</h2>
      <ol class="flex flex-col gap-3 text-sm">
        {products.map((product, i) => (
          <li key={i}>
            <div class="flex items-baseline justify-between gap-3">
              <span class="min-w-0 truncate font-medium">{product.name}</span>
              <span class="shrink-0 tabular-nums text-ink-muted">
                <span class="font-semibold text-ink">{product.qty} terjual</span> · {formatRupiah(product.revenue)}
              </span>
            </div>
            <div aria-hidden="true" class="mt-1.5 h-1.5 rounded-full bg-tag-gray-bg">
              <div class="h-full rounded-full bg-accent" style={{ width: `${(product.qty / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
