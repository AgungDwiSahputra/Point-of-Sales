import { useEffect, useState } from 'preact/hooks';
import { formatCompact, formatRupiah } from '@/lib/format';
import type { SalesBucket } from './summary';

const TICK_COUNT = 4;

// Batas sumbu dibulatkan ke 1, 2, atau 5 kali pangkat sepuluh supaya labelnya mudah dibaca.
function niceStep(max: number): number {
  const raw = Math.max(max, 1) / TICK_COUNT;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 5, 10].find((factor) => factor * magnitude >= raw) ?? 10) * magnitude;
}

export default function SalesChart({ buckets }: { buckets: SalesBucket[] }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  useEffect(() => setActiveIndex(null), [buckets]);

  const step = niceStep(Math.max(...buckets.map((b) => b.total)));
  const top = step * Math.max(1, Math.ceil(Math.max(...buckets.map((b) => b.total)) / step));
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => top - i * step);
  const labelEvery = Math.ceil(buckets.length / 8);
  const active = activeIndex === null ? null : buckets[activeIndex];

  return (
    <figure class="flex flex-col gap-3">
      <figcaption>
        <span class="block text-base font-semibold">Penjualan</span>
        <span class="block min-h-5 text-sm text-ink-muted">
          {active
            ? `${active.title}: ${formatRupiah(active.total)} dari ${active.count} transaksi`
            : 'Ketuk batang untuk melihat rinciannya.'}
        </span>
      </figcaption>

      <div aria-hidden="true" class="flex gap-2 text-xs text-ink-muted">
        <div class="flex h-44 flex-col justify-between text-right tabular-nums">
          {ticks.map((tick) => (
            <span key={tick} class="-my-2 leading-4">
              {formatCompact(tick)}
            </span>
          ))}
        </div>
        <div class="min-w-0 flex-1">
          <div
            class="relative h-44"
            // Layar sentuh mengirim pointerleave begitu jari diangkat; rinciannya harus tetap terbaca.
            onPointerLeave={(e) => e.pointerType === 'mouse' && setActiveIndex(null)}
          >
            <div class="absolute inset-0 flex flex-col justify-between">
              {ticks.map((tick) => (
                <span key={tick} class="h-px bg-line" />
              ))}
            </div>
            <div class="absolute inset-0 flex gap-0.5">
              {buckets.map((bucket, i) => (
                <div
                  key={bucket.title}
                  data-bucket={bucket.label}
                  onPointerEnter={() => setActiveIndex(i)}
                  onPointerDown={() => setActiveIndex(i)}
                  class={`flex flex-1 items-end justify-center rounded ${activeIndex === i ? 'bg-accent/10' : ''}`}
                >
                  {bucket.total > 0 && (
                    <span
                      class={`w-full max-w-6 rounded-t ${activeIndex === i ? 'bg-brand' : 'bg-accent'}`}
                      style={{ height: `max(2px, ${(bucket.total / top) * 100}%)` }}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
          <div class="mt-1.5 flex gap-0.5">
            {buckets.map((bucket, i) => (
              <span key={bucket.title} class="flex w-0 flex-1 justify-center whitespace-nowrap">
                {i % labelEvery === 0 ? bucket.label : ''}
              </span>
            ))}
          </div>
        </div>
      </div>

      <details class="text-sm">
        <summary class="flex min-h-11 cursor-pointer items-center font-medium text-brand">Lihat sebagai tabel</summary>
        <table class="w-full">
          <thead class="text-left text-xs text-ink-muted">
            <tr>
              <th class="py-1 font-medium">Waktu</th>
              <th class="py-1 text-right font-medium">Transaksi</th>
              <th class="py-1 text-right font-medium">Penjualan</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line tabular-nums">
            {buckets.map((bucket) => (
              <tr key={bucket.title}>
                <td class="py-1.5">{bucket.title}</td>
                <td class="py-1.5 text-right">{bucket.count}</td>
                <td class="py-1.5 text-right">{formatRupiah(bucket.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
