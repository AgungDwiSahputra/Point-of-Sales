import { useStore } from '@nanostores/preact';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { ChevronDownIcon } from '@/components/icons';
import MoneyInput from '@/components/ui/MoneyInput';
import { inputClass } from '@/components/ui/TextField';
import { formatRupiah } from '@/lib/format';
import {
  cartTotals,
  discountAmount,
  extraFeeAmount,
  extraFeeNote,
  shippingAmount,
  taxRatePercent,
} from './cartStore';

const QUICK_ADDONS = [
  { label: '+1rb', amount: 1_000 },
  { label: '+2rb', amount: 2_000 },
  { label: '+5rb', amount: 5_000 },
] as const;

export default function Adjustments() {
  const totals = useStore(cartTotals);
  const discount = useStore(discountAmount);
  const taxRate = useStore(taxRatePercent);
  const shipping = useStore(shippingAmount);
  const extraFee = useStore(extraFeeAmount);
  const note = useStore(extraFeeNote);
  const [open] = useState(() => discount > 0 || taxRate > 0 || shipping > 0);

  return (
    <div class="flex flex-col gap-2">
      {/* Input cepat biaya tambahan/add-on (mis. level pedas 5-6 +Rp1.000, extra topping) */}
      <div class="flex flex-col gap-2 rounded-xl border border-line bg-surface-alt p-3 text-sm">
        <div class="flex items-center justify-between gap-2">
          <span class="font-medium text-tag-gray-fg">Biaya tambahan / add-on</span>
          {extraFee > 0 && (
            <button
              type="button"
              onClick={() => {
                extraFeeAmount.set(0);
                extraFeeNote.set('');
              }}
              class="rounded-lg px-2 py-1 text-xs font-semibold text-danger hover:bg-danger-bg"
            >
              Reset
            </button>
          )}
        </div>

        <div class="flex items-center gap-1.5">
          {QUICK_ADDONS.map(({ label, amount }) => (
            <button
              key={amount}
              type="button"
              onClick={() => extraFeeAmount.set(Math.min(9_999_999_999, extraFee + amount))}
              class="min-h-11 shrink-0 rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold tabular-nums text-brand transition hover:bg-accent-tint focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25"
            >
              {label}
            </button>
          ))}
          <MoneyInput
            label="Nominal biaya tambahan"
            value={extraFee || null}
            onValue={(v) => extraFeeAmount.set(v ?? 0)}
            placeholder="0"
            class="min-w-0 flex-1 text-right"
          />
        </div>

        {extraFee > 0 && (
          <input
            type="text"
            maxLength={120}
            aria-label="Keterangan biaya tambahan"
            value={note}
            onInput={(e) => extraFeeNote.set(e.currentTarget.value)}
            placeholder="Keterangan (opsional), mis. Level 5–6"
            class={inputClass}
          />
        )}
      </div>

      {/* Jarang dipakai di tiap transaksi, jadi dilipat supaya tombol bayar tetap dekat. */}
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
    </div>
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
