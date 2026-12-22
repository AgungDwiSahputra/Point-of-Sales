import { useStore } from '@nanostores/preact';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { ChevronDownIcon } from '@/components/icons';
import MoneyInput from '@/components/ui/MoneyInput';
import { inputClass } from '@/components/ui/TextField';
import { formatRupiah } from '@/lib/format';
import { cartTotals, discountAmount, shippingAmount, taxRatePercent } from './cartStore';

// Jarang dipakai di tiap transaksi, jadi dilipat supaya tombol bayar tetap dekat.
export default function Adjustments() {
  const totals = useStore(cartTotals);
  const discount = useStore(discountAmount);
  const taxRate = useStore(taxRatePercent);
  const shipping = useStore(shippingAmount);
  const [open] = useState(() => discount > 0 || taxRate > 0 || shipping > 0);

  return (
    <details open={open} class="group rounded-xl border border-line bg-surface-alt text-sm">
      <summary class="flex min-h-11 cursor-pointer list-none items-center justify-between rounded-xl px-3 font-medium text-tag-gray-fg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25 [&::-webkit-details-marker]:hidden">
        Diskon, pajak, ongkir
        <ChevronDownIcon class="size-4 transition group-open:rotate-180" />
      </summary>
      <div class="flex flex-col gap-2 px-3 pb-3 text-tag-gray-fg">
        <div class="flex items-center justify-between">
          <span>Subtotal</span>
          <span class="tabular-nums text-ink">{formatRupiah(totals.subtotal)}</span>
        </div>
        <Row label="Diskon (Rp)">
          <MoneyInput value={discount || null} onValue={(v) => discountAmount.set(v ?? 0)} class="text-right" />
        </Row>
        <Row label="Pajak (%)">
          <PercentInput value={taxRate} onValue={(v) => taxRatePercent.set(v)} />
        </Row>
        <Row label="Ongkir (Rp)">
          <MoneyInput value={shipping || null} onValue={(v) => shippingAmount.set(v ?? 0)} class="text-right" />
        </Row>
        {totals.tax > 0 && (
          <div class="flex items-center justify-between">
            <span>Nilai pajak</span>
            <span class="tabular-nums text-ink">{formatRupiah(totals.tax)}</span>
          </div>
        )}
      </div>
    </details>
  );
}

function Row({ label, children }: { label: string; children: ComponentChildren }) {
  return (
    <label class="flex items-center justify-between gap-3">
      <span>{label}</span>
      <span class="w-36">{children}</span>
    </label>
  );
}

function PercentInput({ value, onValue }: { value: number; onValue: (value: number) => void }) {
  // Teks mentah disimpan terpisah supaya ketikan setengah jadi seperti "0," tidak terhapus.
  const [text, setText] = useState(value ? String(value) : '');
  useEffect(() => {
    if (value === 0) setText((t) => (Number(t.replace(',', '.')) > 0 ? '' : t));
  }, [value]);

  return (
    <input
      type="text"
      inputMode="decimal"
      placeholder="0"
      value={text}
      onInput={(e) => {
        const next = e.currentTarget.value.replace(/[^\d.,]/g, '');
        e.currentTarget.value = next;
        setText(next);
        onValue(Math.min(100, Number(next.replace(',', '.')) || 0));
      }}
      class={`${inputClass} text-right tabular-nums`}
    />
  );
}
